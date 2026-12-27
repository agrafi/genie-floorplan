"""Offline package schema, validator, and storage round-trip checks."""
import copy
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from jsonschema import Draft202012Validator
from write_synthetic_home import fixture, shutter_fixture

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('genie_storage', ROOT / 'custom_components/genie_floorplan/storage.py')
storage = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(storage)


class PackageTest(unittest.TestCase):
    def test_schema_and_legacy(self):
        schema=json.loads((ROOT/'docs/schema/home-package.schema.json').read_text())
        Draft202012Validator.check_schema(schema)
        for package in (fixture(), shutter_fixture()):
            Draft202012Validator(schema).validate(package)
            storage.validate_editable_home(package)

    def test_portable_package_keeps_target_authority(self):
        package=shutter_fixture()
        with tempfile.TemporaryDirectory() as tmp:
            revision=storage.save_home(tmp,'new-map',package,None)
            self.assertEqual(storage.read_home(tmp,'new-map'),(package,revision,[]))
            granted=storage.save_viewers(tmp,'new-map',['a'*32],revision)
            with self.assertRaises(storage.Conflict):
                storage.save_home(tmp,'new-map',fixture(),revision)
            persisted,_,ids=storage.read_home(tmp,'new-map')
            self.assertEqual(persisted,package)
            self.assertEqual(ids,['a'*32])
            self.assertNotIn('viewer_ids',persisted)
            now=storage.save_home(tmp,'new-map',fixture(),granted)
            self.assertEqual(storage.read_home(tmp,'new-map'),(fixture(),now,['a'*32]))

    def test_rejects_invalid_packages(self):
        package=shutter_fixture()
        for reason in ('extra','wrong-domain','unknown-id','out-of-bounds','duplicate','broken-image','non-raster','mask-missing','too-large'):
            p=copy.deepcopy(package)
            first=p['scene']['floors'][0]; first_asset=next(iter(p['assets']))
            if reason=='extra': p['viewer_ids']=['a'*32]
            elif reason=='wrong-domain': p['bindings']['shutters']['west-shutter']='light.fixture'
            elif reason=='unknown-id': p['bindings']['shutters']['unbound']='cover.fixture_west'
            elif reason=='out-of-bounds': first['shutters'][0]['x']=99
            elif reason=='duplicate': first['shutters'][1]['id']=first['shutters'][0]['id']
            elif reason=='broken-image': p['assets'][first_asset]='data:image/png;base64,AAAA'
            elif reason=='non-raster': p['assets'][first_asset]='not-an-inline-raster'
            elif reason=='mask-missing': del p['assets'][first['rooms'][0]['maskAsset']]
            elif reason=='too-large': p['assets'][first_asset]='a'*(storage.MAX_EDIT_BYTES+1)
            with self.subTest(reason=reason), self.assertRaises(ValueError):
                storage.validate_editable_home(p)

    def test_legacy_scene_and_script_metadata(self):
        package = shutter_fixture()
        entries = ['scene.legacy', {'entity': 'script.example', 'name': 'שם לדוגמה', 'icon': 'light'}]
        package['bindings']['scenes'] = {'main': entries}
        schema = json.loads((ROOT / 'docs/schema/home-package.schema.json').read_text())
        Draft202012Validator(schema).validate(package)
        with tempfile.TemporaryDirectory() as tmp:
            revision = storage.save_home(tmp, 'mixed-shortcuts', package, None)
            self.assertEqual(storage.read_home(tmp, 'mixed-shortcuts'), (package, revision, []))
        for invalid in [dict(entity='lock.fixture'), dict(entity='script.example'),
                        dict(entity='script.invalid', icon='<svg>'), dict(entity='script.invalid', name=' '),
                        dict(entity='script.invalid', service='reload'), dict(icon='script')]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                storage.validate_editable_home({**package, 'bindings': {**package['bindings'], 'scenes': {'main': [*entries, invalid]}}})

    def test_cli(self):
        with tempfile.TemporaryDirectory() as tmp:
            package=Path(tmp)/'fixture.home.json'
            cmd=[sys.executable,str(ROOT/'scripts/validate-home-package.py'),str(package)]
            package.write_text(json.dumps(shutter_fixture()))
            ok=subprocess.run(cmd,capture_output=True,text=True,check=True)
            self.assertIn('Nothing was uploaded',ok.stdout)
            package.write_text('{"scene":{},"scene":{},"bindings":{},"assets":{}}')
            bad=subprocess.run(cmd,capture_output=True,text=True,check=False)
            self.assertEqual(bad.returncode,1)
            self.assertIn('Duplicate JSON property',bad.stderr)
            self.assertNotIn(str(package),bad.stderr)

    def test_night_image_and_dual_lighting_package(self):
        schema = json.loads((ROOT / 'docs/schema/home-package.schema.json').read_text())
        package = shutter_fixture()
        floor = package['scene']['floors'][0]
        floor['nightImage'] = 'floor-main-night'
        package['assets']['floor-main-night'] = package['assets'][floor['image']]
        Draft202012Validator(schema).validate(package)
        storage.validate_editable_home(package)
        with tempfile.TemporaryDirectory() as tmp:
            rev = storage.save_home(tmp, 'dual-lighting', package, None)
            self.assertEqual(storage.read_home(tmp, 'dual-lighting'), (package, rev, []))
        for reason in ('missing-asset', 'bad-key', 'bad-raster'):
            bad = copy.deepcopy(package)
            if reason == 'missing-asset':
                del bad['assets']['floor-main-night']
            elif reason == 'bad-key':
                bad['scene']['floors'][0]['nightImage'] = 'Bad Key'
            elif reason == 'bad-raster':
                bad['assets']['floor-main-night'] = 'data:image/png;base64,AAAA'
            with self.subTest(reason=reason), self.assertRaises(ValueError):
                storage.validate_editable_home(bad)

    def test_multi_entity_light_groups_and_member_filtering(self):
        schema = json.loads((ROOT / 'docs/schema/home-package.schema.json').read_text())
        package = shutter_fixture()
        package['bindings']['lights'] = {
            'lounge': ['light.fixture_a', 'switch.fixture_b'],
            'kitchen': 'switch.fixture_single',
        }
        Draft202012Validator(schema).validate(package)
        storage.validate_editable_home(package)
        with tempfile.TemporaryDirectory() as tmp:
            rev = storage.save_home(tmp, 'multi-lights', package, None)
            self.assertEqual(storage.read_home(tmp, 'multi-lights'), (package, rev, []))
        for invalid in ([], ['light.a'] * 2, [f'light.a{i}' for i in range(9)], ['climate.bad'], ['light.ok', 'cover.bad']):
            bad = copy.deepcopy(package)
            bad['bindings']['lights']['lounge'] = invalid
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                storage.validate_editable_home(bad)
        # Verify _member_bindings in __init__.py filters list light bindings cleanly.
        import ast, types
        init_src = (ROOT / 'custom_components/genie_floorplan/__init__.py').read_text()
        tree = ast.parse(init_src)
        fn_node = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == '_member_bindings')
        ns = {'POLICY_READ': 'read'}
        exec(compile(ast.Module(body=[fn_node], type_ignores=[]), '<init>', 'exec'), ns)
        _member_bindings = ns['_member_bindings']
        allowed = {'light.fixture_a', 'switch.fixture_single'}
        user = types.SimpleNamespace(permissions=types.SimpleNamespace(check_entity=lambda eid, p: eid in allowed))
        filtered = _member_bindings({
            'lights': {
                'lounge': ['light.fixture_a', 'switch.fixture_b'],
                'dining': ['light.denied_1', 'switch.denied_2'],
                'kitchen': 'switch.fixture_single',
            }
        }, user)
        self.assertEqual(filtered['lights'], {'lounge': ['light.fixture_a'], 'kitchen': 'switch.fixture_single'})

    def test_placement_categories_and_cover(self):
        schema = json.loads((ROOT / 'docs/schema/home-package.schema.json').read_text())
        package = shutter_fixture()
        package['scene']['floors'][0]['placements'] = [
            {'id': 'ac-main', 'name': 'Main AC', 'x': 20, 'y': 30, 'effect': [20, 30], 'kind': 'device', 'icon': 'climate', 'category': 'climate'},
            {'id': 'tv-main', 'name': 'Living TV', 'x': 40, 'y': 30, 'effect': [40, 30], 'kind': 'device', 'icon': 'media', 'category': 'media'},
            {'id': 'gate-1', 'name': 'Parking Gate', 'x': 60, 'y': 30, 'effect': [60, 30], 'kind': 'device', 'icon': 'shade', 'category': 'utilities'},
            {'id': 'lamp-1', 'name': 'Floor Lamp', 'x': 80, 'y': 30, 'effect': [80, 30], 'kind': 'light', 'icon': 'light'},
        ]
        package['bindings']['placements'] = {
            'ac-main': 'climate.fixture_ac',
            'tv-main': 'media_player.fixture_tv',
            'gate-1': 'cover.fixture_gate',
            'lamp-1': 'light.fixture_lamp',
        }
        Draft202012Validator(schema).validate(package)
        storage.validate_editable_home(package)
        with tempfile.TemporaryDirectory() as tmp:
            rev = storage.save_home(tmp, 'categorized', package, None)
            self.assertEqual(storage.read_home(tmp, 'categorized'), (package, rev, []))
        for bad_cat in ('security', '', 42, None):
            bad = copy.deepcopy(package)
            bad['scene']['floors'][0]['placements'][0]['category'] = bad_cat
            with self.subTest(bad_cat=bad_cat), self.assertRaises(ValueError):
                storage.validate_editable_home(bad)

    def test_floor_zones(self):
        schema = json.loads((ROOT / 'docs/schema/home-package.schema.json').read_text())
        package = shutter_fixture()
        package['scene']['floors'][0]['zones'] = [
            {'id': 'zone-living', 'name': 'סלון ומטבח', 'nameEn': 'Living & Kitchen', 'x': 5, 'y': 10, 'width': 55, 'height': 60},
            {'id': 'zone-yard', 'name': 'חצר', 'x': 50, 'y': 50, 'width': 50, 'height': 50},
        ]
        Draft202012Validator(schema).validate(package)
        storage.validate_editable_home(package)
        with tempfile.TemporaryDirectory() as tmp:
            rev = storage.save_home(tmp, 'zoned-map', package, None)
            self.assertEqual(storage.read_home(tmp, 'zoned-map'), (package, rev, []))
        for reason in ('too-small', 'out-of-bounds', 'duplicate', 'too-many', 'extra'):
            bad = copy.deepcopy(package)
            if reason == 'too-small':
                bad['scene']['floors'][0]['zones'][0]['width'] = 9.9
            elif reason == 'out-of-bounds':
                bad['scene']['floors'][0]['zones'][1]['x'] = 51
            elif reason == 'duplicate':
                bad['scene']['floors'][1]['zones'] = [{'id': 'zone-living', 'name': 'Dup', 'x': 0, 'y': 0, 'width': 40, 'height': 40}]
            elif reason == 'too-many':
                bad['scene']['floors'][0]['zones'] = [
                    {'id': f'z-{i}', 'name': f'Z{i}', 'x': 0, 'y': 0, 'width': 20, 'height': 20} for i in range(9)
                ]
            elif reason == 'extra':
                bad['scene']['floors'][0]['zones'][0]['zoom'] = 2
            with self.subTest(reason=reason), self.assertRaises(ValueError):
                storage.validate_editable_home(bad)


if __name__=='__main__':
    unittest.main()
