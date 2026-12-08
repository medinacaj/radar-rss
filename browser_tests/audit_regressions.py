"""Deterministic browser regressions for backup, routes and article controls.
Run: /workspace/radar-audit-tools/bin/python browser_tests/audit_regressions.py
"""
import json
from datetime import datetime
import os
import threading
import unittest
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
import responsive_smoke as fixtures


class AuditRegressions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), fixtures.QuietHandler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.base = f'http://127.0.0.1:{cls.server.server_port}/'
        cls.playwright = sync_playwright().start()
        options = {'headless': True, 'args': ['--no-sandbox']}
        if os.environ.get('RADAR_CHROMIUM_EXECUTABLE'):
            options['executable_path'] = os.environ['RADAR_CHROMIUM_EXECUTABLE']
        cls.browser = cls.playwright.chromium.launch(**options)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        self.context = self.browser.new_context(service_workers='block')
        self.page = self.context.new_page()
        self.page.route('**/data/**', fixtures.make_route)
        self.page.route('https://example.com/**', lambda route: route.abort())
        self.errors = []
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))
        self.page.goto(self.base)
        self.page.wait_for_function('() => state.ready && document.querySelector(".article-card")')

    def tearDown(self):
        self.context.close()

    def test_provider_pause_does_not_count_deferred_as_failed(self):
        expiry = '2026-12-04T08:53:08.852221Z'
        def row(i, state, kind=None):
            feed = {'id': f'mock-{i}', 'name': f'Fuente {i}', 'state': state}
            if kind:
                feed['diagnostics'] = [{'kind': kind, 'provider': 'news.google.com',
                                        'retry_not_before': expiry}]
                if kind == 'rate_limited':
                    feed['diagnostics'][0]['http_status'] = 429
            return feed
        feeds = ([row(0, 'error', 'rate_limited')] +
                 [row(i, 'error', 'rate_limited_deferred') for i in range(1, 207)] +
                 [row(i, 'error') for i in range(207, 214)] +
                 [row(i, 'stale') for i in range(214, 217)] +
                 [row(i, 'ok') for i in range(217, 443)])
        status = {'version': 1, 'checked_at': '2026-12-04T07:52:26Z',
                  'feeds': feeds, 'errors': 214, 'stale': 3}
        self.page.route('**/status.json*', lambda route: route.fulfill(
            json=status))
        for width, when, expected in [
            (390, '2026-12-04T08:30:00Z', 'No se volverá a intentar antes de'),
            (1440, '2026-12-04T08:53:08.852221Z', 'no confirma que el proveedor se haya recuperado'),
            (1440, '2026-12-04T09:30:00Z', 'no confirma que el proveedor se haya recuperado'),
        ]:
            with self.subTest(width=width, when=when):
                self.page.set_viewport_size({'width': width, 'height': 850})
                self.page.clock.set_fixed_time(datetime.fromisoformat(when))
                self.page.reload()
                self.page.wait_for_function("() => state.ready && state.health.length === 443")
                if self.page.locator('#appSidebar').evaluate('(node) => node.inert'):
                    self.page.locator('#menuToggle').click()
                trigger = self.page.locator('#feedHealthIndicator')
                expect(trigger).to_have_accessible_name('217 fuentes con avisos. Ver detalles')
                trigger.press('Enter')
                dialog = self.page.get_by_role('dialog', name='Estado de las fuentes')
                expect(dialog).to_be_visible()
                overview = dialog.locator('#feedHealthOverview')
                for value in ('1 consulta limitada por un proveedor', '206 consultas aplazadas sin realizar',
                              '7 consultas con otros errores', '3 fuentes sin novedades recientes',
                              'Google Noticias', expected):
                    expect(overview).to_contain_text(value)
                expect(dialog.locator('.feed-health-item').first).to_contain_text('HTTP 429')
                expect(dialog.locator('.feed-health-item').nth(1)).to_contain_text('La consulta no se hizo')
                expect(dialog.locator('.feed-health-item').nth(207)).to_contain_text('No disponible')
                self.page.keyboard.press('Escape')
                expect(dialog).not_to_be_visible()
                if width == 1440:
                    expect(trigger).to_be_focused()
                self.page.evaluate("goTo('all')")
                expect(self.page.locator('#articleGrid .article-card').first).to_be_visible()
                self.page.locator('#themeToggle').click()
                self.page.evaluate("openSettings('health')")
                expect(self.page.locator('#healthSummary')).to_contain_text(expected)
                expect(self.page.locator('#healthSummary')).to_contain_text('206 consultas aplazadas sin realizar')
        self.assertFalse(self.errors)

    def test_provider_pause_schema_fallback_and_recovery(self):
        source = {'id': 'mock', 'name': 'Prueba', 'state': 'error', 'error': 'HTTP 429'}
        status = {'version': 1, 'checked_at': fixtures.STAMP, 'feeds': [source], 'errors': 1, 'stale': 0}
        self.page.route('**/status.json*', lambda route: route.fulfill(json=status))
        def render():
            self.page.reload()
            self.page.wait_for_function("() => state.ready && state.health.length === 1")
            self.page.evaluate("openFeedHealth()")
            return self.page.locator('#feedHealthOverview')
        overview = render()
        expect(overview).to_contain_text('1 consulta con otro error')
        expect(self.page.locator('#feedHealthIssues')).to_contain_text('no indica cuándo')
        source['diagnostics'] = [None, {'kind': 'rate_limited_deferred', 'retry_not_before': 'inválido'}]
        overview = render()
        expect(overview).to_contain_text('1 consulta aplazada sin realizar')
        expect(overview).to_contain_text('no indica cuándo')
        source['diagnostics'].insert(0, {'kind': 'timeout'})
        overview = render()
        expect(overview).to_contain_text('1 consulta con otro error')
        expect(overview).not_to_contain_text('consulta aplazada sin realizar')
        expect(self.page.locator('#feedHealthIssues')).to_contain_text('El RSS principal falló')
        expect(self.page.locator('#feedHealthIssues')).to_contain_text('La consulta alternativa se aplazó')
        source['state'] = 'ok'  # Structural diagnostics cannot override a successful read.
        status['errors'] = 0
        overview = render()
        expect(overview).to_have_text('1 de 1 fuentes se leyeron bien en la última revisión.')
        expect(self.page.locator('#feedHealthIndicator')).not_to_be_visible()
        self.assertFalse(self.errors)

    def test_about_and_settings_accessible_tabs(self):
        self.page.evaluate("document.getElementById('footerInfo').click()")
        about = self.page.get_by_role('dialog', name='Acerca de Radar-RSS')
        expect(about).to_be_visible()
        expect(about).to_contain_text('cada hora')
        self.page.keyboard.press('Escape')
        self.page.evaluate("openSettings()")
        settings = self.page.get_by_role('dialog', name='Configuración')
        tabs = settings.get_by_role('tablist').get_by_role('tab')
        expect(tabs).to_have_count(5)
        tabs.first.focus()
        self.page.keyboard.press('ArrowRight')
        expect(tabs.nth(1)).to_be_focused()
        expect(tabs.nth(1)).to_have_attribute('aria-selected', 'true')
        expect(settings.get_by_role('tabpanel', name='Lectura y filtros')).to_be_visible()
        self.page.keyboard.press('End')
        expect(tabs.last).to_be_focused()
        expect(tabs.last).to_have_attribute('aria-selected', 'true')
        self.page.keyboard.press('Home')
        expect(tabs.first).to_have_attribute('aria-selected', 'true')
        self.page.keyboard.press('Escape')
        expect(settings).not_to_be_visible()
        self.assertFalse(self.errors)

    def test_source_option_search_keeps_selection_and_recovers(self):
        self.page.evaluate("goTo('all')")
        self.page.wait_for_function("() => state.pageView==='feed'")
        self.page.set_viewport_size({'width': 1440, 'height': 900})
        self.page.locator('#sidebarFeedOptions > summary').click()
        search = self.page.locator('#sourceOptionSearch')
        expect(search).to_be_visible()
        select = self.page.locator('#sourceSelect')
        source = select.locator('option').nth(1).get_attribute('value')
        source_name = self.page.evaluate('(id)=>state.sources.find(s=>s.id===id).name', source)
        initial = select.locator('option').count()
        search.fill(source_name)
        expect(select.locator(f'option[value="{source}"]')).to_have_count(1)
        search.fill('no-coincidence-zzzz')
        expect(select.locator('option')).to_have_count(1)
        expect(self.page.locator('#sourceOptionStatus')).to_have_text('Sin fuentes coincidentes')
        search.press('Escape')
        expect(select.locator('option')).to_have_count(initial)
        search.fill(source_name)
        search.press('Enter')
        expect(select).to_be_focused()
        self.page.select_option('#sourceSelect', source)
        self.page.wait_for_function('(id)=>state.feed===id', arg=source)
        expect(search).to_have_value('')
        expect(select).to_have_value(source)
        self.assertFalse(self.errors)

    def test_invalid_hash_and_reset(self):
        self.page.goto(self.base + '#%')
        self.page.wait_for_function('() => state.ready')
        self.page.wait_for_timeout(100)
        self.assertFalse(self.errors)
        self.assertGreater(self.page.locator('.article-card').count(), 0)
        self.page.on('dialog', lambda dialog: dialog.accept())
        self.page.evaluate("document.getElementById('resetSettings').click()")
        reset_theme = self.page.evaluate('state.theme')
        self.page.reload()
        self.page.wait_for_function('() => state.ready')
        self.assertEqual(self.page.evaluate('state.theme'), reset_theme)

    def test_placeholder_and_empty_tags(self):
        self.page.evaluate("goTo('all')")
        self.page.wait_for_function("() => state.pageView==='feed'")
        self.assertFalse(self.page.locator('#libraryTagFilter').is_visible())
        for item_id in ['noticia-1', 'noticia-0']:
            placeholder = self.page.locator(f'#articleGrid [data-article-id="{item_id}"] .article-cover-placeholder')
            # PR106 restored aligned typographic covers when an image is absent.
            # Keep that cover distinguishable from an invented photograph.
            expect(placeholder).to_be_visible()
            expect(placeholder.locator('img')).to_have_count(0)
            expect(placeholder.locator('.article-cover-publisher')).not_to_be_empty()
            self.page.locator(f'#articleGrid [data-article-id="{item_id}"] .article-also').click()
            self.assertTrue(self.page.locator('#articleReaderDialog').is_visible())
            self.page.locator('#readerClose').click()
        self.page.locator('#articleGrid .article-also').first.click()
        self.page.locator('#libraryTagInput').fill('Research')
        self.page.locator('.reader-tag-create button').click()
        self.page.locator('#readerClose').click()
        self.page.locator('#sidebarFeedOptions > summary').click()
        self.assertTrue(self.page.locator('#libraryTagFilter').is_visible())
        self.page.locator('#articleGrid .article-also').first.click()
        self.page.locator('#libraryReaderTags button').click()
        self.page.locator('#readerClose').click()
        self.assertFalse(self.page.locator('#libraryTagFilter').is_visible())

    def test_complete_backup_and_live_import(self):
        self.page.evaluate("""() => {
            localStorage.setItem('radar-followed-topics','["robotics"]');
            localStorage.setItem('radar-v12-preferences',JSON.stringify({mine:true,categories:['02 - Tecnología'],briefing:'mine'}));
            localStorage.setItem('radar-v12-saved-searches',JSON.stringify([{label:'Research',query:'chips',geo:'all',category:'all',feed:'',age:7}]));
            localStorage.setItem('radar-lite','true');
        }""")
        self.page.reload()
        self.page.wait_for_function('() => state.ready')
        with self.page.expect_download() as download:
            self.page.evaluate("document.getElementById('exportData').click()")
        with open(download.value.path()) as saved:
            backup = json.load(saved)
        self.assertEqual(backup['modules']['followedTopics'], ['robotics'])
        self.assertEqual(backup['modules']['savedSearches'][0]['label'], 'Research')
        self.assertEqual(backup['modules']['v12Preferences']['categories'], ['02 - Tecnología'])
        self.assertTrue(backup['preferences']['lite'])
        backup['modules']['followedTopics'] = ['quantum']
        backup['modules']['savedSearches'][0]['label'] = 'Restored now'
        backup['modules']['v12Preferences']['categories'] = ['07 - Concepción']
        backup['preferences']['lite'] = False
        self.page.locator('#importData').set_input_files({'name':'backup.json','mimeType':'application/json','buffer':json.dumps(backup).encode()})
        self.page.wait_for_function("() => document.getElementById('dataNotice').textContent==='Respaldo importado correctamente.'")
        self.assertFalse(self.page.evaluate('state.lite'))
        self.assertFalse(self.page.locator('body').evaluate("node=>node.classList.contains('lite')"))
        self.assertEqual(self.page.evaluate('window.RadarV12.briefingCategories()'), ['07 - Concepción'])
        self.assertIn('Restored now', self.page.locator('#v12SavedSearches').inner_text())
        self.assertIn('quantum', self.page.locator('#followedNav').text_content())
        self.assertFalse(self.errors)


    def import_backup(self, backup):
        self.page.locator('#importData').set_input_files({'name':'backup.json','mimeType':'application/json','buffer':json.dumps(backup).encode()})
        self.page.wait_for_function("() => document.getElementById('dataNotice').textContent==='Respaldo importado correctamente.'")

    def test_read_history_and_agenda_backup_roundtrip(self):
        agenda = {'version': 1, 'saved': ['event-one', 'expired-event'], 'view': 'calendar'}
        self.page.evaluate("""value => {
          state.read=new Set(Array.from({length:5000},(_,i)=>'read-'+i));
          RadarAgenda.restorePreferences(value);
        }""", agenda)
        with self.page.expect_download() as download:
            self.page.evaluate("document.getElementById('exportData').click()")
        with open(download.value.path()) as saved:
            backup = json.load(saved)
        self.assertEqual(backup['modules']['agendaPreferences'], agenda)
        self.page.evaluate('() => {state.read.clear();RadarAgenda.clearPreferences();}')
        self.import_backup(backup)
        self.assertEqual(self.page.evaluate('state.read.size'), 5000)
        self.assertTrue(self.page.evaluate("state.read.has('read-0')"))
        self.assertEqual(self.page.evaluate('RadarAgenda.exportPreferences()'), agenda)
        self.assertFalse(self.errors)

    def test_invalid_agenda_backup_does_not_partially_import(self):
        before = self.page.evaluate('() => ({theme:state.theme,read:[...state.read],agenda:RadarAgenda.exportPreferences()})')
        backup = {'format':'radar-rss-settings-v3', 'preferences':{'theme':'dark' if before['theme'] != 'dark' else 'light'},
                  'read':['unexpected'], 'modules':{'agendaPreferences':{'version':1,'saved':['duplicate','duplicate'],'view':'calendar'}}}
        self.page.locator('#importData').set_input_files({'name':'invalid.json','mimeType':'application/json','buffer':json.dumps(backup).encode()})
        self.page.wait_for_function("() => document.getElementById('dataNotice').textContent==='Archivo inválido o incompatible.'")
        after = self.page.evaluate('() => ({theme:state.theme,read:[...state.read],agenda:RadarAgenda.exportPreferences()})')
        self.assertEqual(after, before)

    def test_reset_preserves_saved_activities_and_explicit_clear_removes_them(self):
        self.page.evaluate("RadarAgenda.restorePreferences({version:1,saved:['keep-event'],view:'calendar'})")
        self.page.on('dialog', lambda dialog: dialog.accept())
        self.page.evaluate("document.getElementById('resetSettings').click()")
        self.assertEqual(self.page.evaluate('RadarAgenda.exportPreferences()'), {'version':1,'saved':['keep-event'],'view':'list'})
        self.page.evaluate("document.getElementById('clearAgendaSaved').click()")
        self.assertEqual(self.page.evaluate('RadarAgenda.exportPreferences()'), {'version':1,'saved':[],'view':'list'})

    def test_full_storage_does_not_abort_global_preference_reset(self):
        self.page.evaluate("""() => {
          setTheme('dark',true);state.density='compact';
          RadarAgenda.restorePreferences({version:1,saved:['keep-event'],view:'calendar'});
          Storage.prototype.setItem=function(){throw new DOMException('Quota exceeded','QuotaExceededError')};
        }""")
        self.page.on('dialog',lambda dialog:dialog.accept())
        self.page.evaluate("document.getElementById('resetSettings').click()")
        self.assertEqual(self.page.evaluate('state.density'),'comfortable')
        self.assertEqual(self.page.evaluate('RadarAgenda.exportPreferences().saved'),['keep-event'])
        self.assertIn('agenda',self.page.locator('#dataNotice').text_content())
        self.assertFalse(self.errors)

    def test_legacy_backups_preserve_module_preferences(self):
        self.page.evaluate("RadarAgenda.restorePreferences({version:1,saved:['legacy-keep'],view:'calendar'})")
        self.page.evaluate("""() => {
          localStorage.setItem('radar-followed-topics','["robotics"]');
          localStorage.setItem('radar-v12-preferences',JSON.stringify({mine:true,categories:['02 - Tecnología'],briefing:'mine'}));
          localStorage.setItem('radar-v12-saved-searches',JSON.stringify([{label:'Keep this',query:'chips',geo:'all'}]));
        }""")
        for version in ['v2', 'v3']:
            self.import_backup({'format':'radar-rss-settings-' + version,'preferences':{'theme':'dark'}})
            self.assertEqual(self.page.evaluate("JSON.parse(localStorage.getItem('radar-followed-topics'))"), ['robotics'])
            self.assertEqual(self.page.evaluate("window.RadarV12.briefingCategories()"), ['02 - Tecnología'])
            self.assertIn('Keep this', self.page.locator('#v12SavedSearches').text_content())
            self.assertEqual(self.page.evaluate('RadarAgenda.exportPreferences()'), {'version':1,'saved':['legacy-keep'],'view':'calendar'})
        self.assertFalse(self.errors)

    def test_malformed_modules_are_normalized(self):
        self.import_backup({'format':'radar-rss-settings-v3','preferences':{},'modules':{
            'followedTopics':[None, {}, '', '  robotics  ', 'robotics', 'x' * 200],
            'v12Preferences':{'mine':'yes','categories':['unknown',None,'07 - Concepción'],'briefing':'cat:unknown'},
            'savedSearches':[None,{}, {'label':'Bad geography','query':'','geo':'bogus'},
                            {'label':'Valid','query':'chips','geo':'all','age':999,'feed':'unknown','category':'unknown'}]}})
        self.assertEqual(self.page.evaluate("JSON.parse(localStorage.getItem('radar-followed-topics'))"), ['robotics', 'x' * 40])
        self.assertEqual(self.page.evaluate("JSON.parse(localStorage.getItem('radar-v12-preferences'))"), {'mine':False,'categories':['07 - Concepción'],'briefing':'all'})
        self.assertEqual(self.page.evaluate("JSON.parse(localStorage.getItem('radar-v12-saved-searches'))"), [{'label':'Valid','query':'chips','geo':'all','age':0,'category':'all','feed':''}])
        self.assertFalse(self.errors)


if __name__ == '__main__':
    unittest.main(verbosity=2)
