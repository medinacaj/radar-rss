"""Offline browser regressions for overlapping selections and saved searches.

Run with the same Playwright dependency as responsive_smoke.py.
Set RADAR_CHROMIUM_EXECUTABLE to use an installed Chromium.
"""
import os
import threading
import unittest
from http.server import ThreadingHTTPServer
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
import responsive_smoke as fixtures


class ConcepcionRegressions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), fixtures.QuietHandler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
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
        self.context.route('**/*', lambda route: route.continue_()
                           if urlsplit(route.request.url).hostname == '127.0.0.1'
                           else route.abort())
        self.page = self.context.new_page()
        self.page.route('**/data/**', fixtures.make_route)
        self.page.goto(f'http://127.0.0.1:{self.server.server_port}/')
        self.page.wait_for_function('() => state.ready && document.querySelector(".article-card")')

    def tearDown(self):
        self.context.close()

    def test_opening_a_list_resets_document_scroll(self):
        page = self.page
        page.locator('.footer').evaluate("footer => { footer.style.minHeight = '1800px'; }")
        heading = page.locator('#feedHeading')
        all_entries = page.locator('#categoryNav [data-destination="all"]')
        for width in (1440, 390):
            with self.subTest(width=width):
                page.set_viewport_size({'width': width, 'height': 640})

                def open_sidebar():
                    if width < 950:
                        page.locator('#menuToggle').click()

                open_sidebar()
                page.get_by_role('button', name='Nueva carpeta', exact=True).click()
                folder = f'Lecturas {width}'
                name = page.locator('#folderNameInput')
                name.fill(folder)
                name.press('Enter')
                all_entries.click()
                expect(heading).to_be_visible()
                expect(all_entries).to_have_attribute('aria-current', 'page')
                expect(heading).to_have_text('Todas las noticias')

                catalog = page.locator('#libraryFolderNav .system-folder-link').first
                personal = page.locator('#libraryFolderNav .library-folder-row .nav-link').filter(has_text=folder)
                saved = page.locator('#categoryNav [data-mode="saved"]')
                for control, expected in (
                    (catalog, 'Inteligencia Artificial'),
                    (catalog, 'Inteligencia Artificial'),
                    (personal, folder),
                    (all_entries, 'Todas las noticias'),
                    (saved, 'Todas las noticias'),
                ):
                    scroll_before = page.evaluate("() => { window.scrollTo({top: 700, behavior: 'instant'}); return window.scrollY; }")
                    self.assertGreater(scroll_before, 100, expected)
                    open_sidebar()
                    control.click()
                    expect(heading).to_have_text(expected)
                    page.wait_for_function('() => window.scrollY === 0', timeout=2500)

    def test_manager_shortcuts_and_visible_folder_context(self):
        for width in (390, 1440):
            with self.subTest(width=width):
                self.page.set_viewport_size({'width': width, 'height': 844})
                if width < 950:
                    self.page.locator('#menuToggle').click()
                create = self.page.get_by_role('button', name='Nueva carpeta', exact=True)
                create.press('Enter')
                self.assertTrue(self.page.get_by_role('dialog', name='Nueva carpeta de fuentes').is_visible())
                self.assertEqual(self.page.evaluate('document.activeElement.id'), 'folderNameInput')
                self.page.keyboard.press('Escape')
                manage = self.page.get_by_role('button', name='Gestionar fuentes', exact=True)
                manage.press('Enter')
                self.assertTrue(self.page.locator('#settingsDialog').is_visible())
                self.assertEqual(self.page.evaluate('document.activeElement.id'), 'settingsSourceSearch')
                self.assertIsNone(self.page.locator('#sourceManagerTools').get_attribute('open'))
                first_source = self.page.locator('#settingsSources [data-source-id]').first
                footer = self.page.locator('#settingsDone')
                self.assertLess(first_source.bounding_box()['y'], footer.bounding_box()['y'])
                self.page.keyboard.press('Escape')
                self.assertTrue(manage.evaluate('(button) => document.activeElement === button'))
                self.page.locator('#libraryFolderNav .system-folder-link').first.click()
                heading = self.page.locator('#feedHeading')
                expect(heading).to_have_text('Inteligencia Artificial')
                self.assertGreater(heading.bounding_box()['width'], 10)
                self.page.locator('#categoryNav [data-destination="all"]').evaluate('(button) => button.click()')
                expect(heading).to_have_text('Todas las noticias')

    def test_partial_latam_selection_is_completed_without_removing_concepcion(self):
        self.page.evaluate("""() => {
            localStorage.setItem('radar-v12-preferences', JSON.stringify({mine:true,
                categories:['01 - Inteligencia Artificial','07 - Concepción'],briefing:'mine'}));
        }""")
        self.page.reload()
        self.page.wait_for_function('() => state.ready && document.querySelector(".article-card")')
        latam = self.page.locator('#v12MineCategories button').filter(has_text='Latinoamérica')
        self.assertEqual(latam.get_attribute('aria-pressed'), 'false')
        latam.evaluate('(button) => button.click()')
        selected = self.page.evaluate("JSON.parse(localStorage.getItem('radar-v12-preferences')).categories")
        self.assertEqual(set(selected), set(fixtures.CATEGORIES) - {'02 - Tecnología', '03 - Internacionales'})
        latam.evaluate('(button) => button.click()')
        self.assertEqual(self.page.evaluate("JSON.parse(localStorage.getItem('radar-v12-preferences')).categories"),
                         ['01 - Inteligencia Artificial'])

    def test_new_chile_saved_search_preserves_geographic_scope(self):
        self.page.evaluate("location.hash='#region/chile'")
        self.page.wait_for_function("() => document.querySelectorAll('#articleGrid>.article-card').length===5")
        before = self.page.locator('#articleGrid>.article-card').evaluate_all('nodes=>nodes.map(n=>n.dataset.articleId)')
        self.page.evaluate("document.getElementById('v12SaveSearch').click()")
        self.page.locator('.v12-saved-open').evaluate('(button)=>button.click()')
        self.page.wait_for_timeout(100)
        self.assertEqual(self.page.evaluate('location.hash'), '#region/chile')
        self.assertEqual(self.page.locator('#articleGrid>.article-card').evaluate_all('nodes=>nodes.map(n=>n.dataset.articleId)'), before)

    def test_import_event_refreshes_selection_and_saved_searches_without_reload(self):
        self.page.evaluate("""() => {
            localStorage.setItem('radar-v12-preferences', JSON.stringify({mine:true,
                categories:['07 - Concepción'],briefing:'cat:07 - Concepción'}));
            localStorage.setItem('radar-v12-saved-searches',JSON.stringify([
                {label:'Mi búsqueda restaurada',query:'',geo:'chile',age:0,category:'all',feed:''}]));
            localStorage.setItem('radar-lite','true');
            window.dispatchEvent(new Event('radar-preferences-imported'));
        }""")
        self.assertEqual(self.page.evaluate('window.RadarV12.briefingCategories()'), ['07 - Concepción'])
        self.assertEqual(self.page.locator('.v12-saved-open').all_text_contents(), ['Mi búsqueda restaurada'])
        self.assertTrue(self.page.evaluate('state.lite && document.body.classList.contains("lite")'))

    def test_restoring_chile_search_from_another_route_preserves_source(self):
        self.page.evaluate("location.hash='#region/chile'")
        self.page.wait_for_function("() => document.querySelectorAll('#articleGrid>.article-card').length===5")
        self.page.locator('#sidebarFeedOptions > summary').click()
        self.page.locator('#sourceSelect').select_option('medio-3')
        self.page.evaluate("document.getElementById('v12SaveSearch').click()")
        self.page.evaluate("location.hash='#noticias'")
        self.page.wait_for_function("() => document.getElementById('feedHeading').textContent==='Todas las noticias'")
        self.page.locator('.v12-saved-open').evaluate('(button)=>button.click()')
        self.page.wait_for_function("() => document.getElementById('feedHeading').textContent==='Chile'")
        self.assertEqual(self.page.locator('#sourceSelect').input_value(), 'medio-3')
        self.assertEqual(self.page.locator('#articleGrid>.article-card').count(), 3)


if __name__ == '__main__':
    unittest.main(verbosity=2)
