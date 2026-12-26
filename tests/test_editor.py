"""End-to-end checks for the local-file edition. Requires Python, Playwright and Chrome."""
import csv
import io
import json
import tempfile
import unittest
from pathlib import Path
from playwright.sync_api import sync_playwright

HOME = (Path(__file__).resolve().parents[1] / 'index.html').as_uri()


class Editor(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(channel="chrome", headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.page = self.browser.new_page(viewport={"width": 1440, "height": 900})
        self.page.set_default_timeout(2500)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.on("console", lambda msg: self.errors.append(msg.text) if msg.type == "error" else None)
        self.page.goto(HOME)
        self.page.wait_for_selector("#empty")
        self.at = self.page.locator

    def load_fixture(self, choice=False):
        self.page.add_script_tag(path=str(Path(__file__).with_name("fixture.js")))
        data = self.page.evaluate("(choice) => fixture(choice)", choice)
        self.at("#open-json").set_input_files({
            "name":"test.json","mimeType":"application/json","buffer":json.dumps(data).encode()
        })
        self.at(".node.start").wait_for()

    def tearDown(self):
        self.page.close()
        self.assertEqual([], self.errors)

    def click(self, selector):
        self.at(selector).click()

    def menu_action(self, name):
        self.at("#menu button").filter(has_text=name).first.click()

    def project(self):
        return self.page.evaluate("""() => {
          const data = JSON.parse(localStorage.getItem('storyboard.projects.v1'));
          return data.projects[data.active];
        }""")

    def center(self, selector):
        rect = self.at(selector).first.bounding_box()
        return rect["x"] + rect["width"] / 2, rect["y"] + rect["height"] / 2

    def drag(self, selector, target):
        start = self.center(selector)
        end = self.center(target) if isinstance(target, str) else target
        self.page.mouse.move(*start)
        self.page.mouse.down()
        self.page.mouse.move(*end, steps=10)
        self.page.mouse.up()

    def blank(self):
        self.click("#project")
        self.menu_action("New project")
        self.at('[name="name"]').fill("Branch test")
        self.click("#submit")
        self.assertTrue(self.at("#empty").is_visible())

    def create(self, kind, text=None, point=None):
        selector = f"#templates [data-type={kind}]"
        if point:
            self.drag(selector, point)
        else:
            self.click(selector)
        if text is not None:
            self.at("#dialog [name=text]").fill(text)
            self.click("#submit")

    def export(self, ext, scope=None):
        self.click("#export")
        if scope:
            self.at("select[name=scope]").select_option(scope)
        self.click(f"#dialog [value={ext}]")
        with self.page.expect_download() as event:
            self.click("#submit")
        self.assertTrue(event.value.suggested_filename.endswith("." + ext))
        return event.value.path().read_text(encoding="utf-8-sig")

    def test_condition_and_history(self):
        self.load_fixture()
        # true and false used to get flipped here
        self.assertEqual(self.export("txt"), self.export("txt"))
        self.assertEqual(["true", "false"], self.page.evaluate("Story.types.condition.outputs"))
        self.click("#preview")
        self.click("[data-pick='0']")
        self.assertIn("royal seal", self.at(".preview-card").inner_text())
        self.click("[data-pick='0']")
        self.assertIn("Elara", self.at(".preview-card").inner_text())
        self.click("#previous")
        self.click("[data-pick='1']")
        self.assertIn("Finn", self.at(".preview-card").inner_text())
        self.click("[data-pick='0']")
        self.assertIn("End of conversation", self.at(".preview-card").inner_text())
        self.click("#restart")
        self.assertIn("Rowan", self.at(".preview-card").inner_text())
        self.click("#close-dialog")
        self.click(".node.condition .node-text")
        self.at("textarea").fill("Has the gate opened?")
        self.click("#submit")
        self.click("#undo")
        self.assertIn("royal seal", self.at(".node.condition").inner_text())
        self.click("#redo")
        self.page.reload()
        self.assertIn("gate opened", self.at(".node.condition").inner_text())

    def test_first_run_and_migration(self):
        base = Path(__file__).resolve().parents[1] / 'base.json'
        self.assertEqual(json.loads(base.read_text(encoding='utf-8')), self.project())
        self.assertEqual([], self.project()['nodes'])
        self.assertEqual([], self.project()['characters'])
        self.click("#project")
        self.assertNotIn('example', self.at('#menu').inner_text().lower())
        self.page.add_script_tag(path=str(Path(__file__).with_name("fixture.js")))
        self.page.evaluate("""() => {
          const edited = fixture();
          edited.nodes[2].text = 'Keep this one.';
          localStorage.setItem('storyboard.projects.v1', JSON.stringify({
            active:0, projects:[fixture(), edited, fixture(true)]
          }));
        }""")
        self.page.reload()
        self.assertEqual([], self.project()['nodes'])
        self.click("#project")
        self.menu_action('The Hollow Crown')
        self.assertEqual('Keep this one.',self.project()['nodes'][2]['text'])
        self.page.reload()
        self.assertEqual('Keep this one.',self.project()['nodes'][2]['text'])

    def test_backspace_delete_and_history(self):
        self.load_fixture()
        before = self.project()
        self.at(".node.dialogue .node-head").first.click(position={"x":150,"y":13})
        wire = self.at('#links [data-output="true"] .wire-hit')
        point = wire.evaluate("""el => {
          const pt = el.getPointAtLength(el.getTotalLength()/2).matrixTransform(el.getScreenCTM());
          return [pt.x,pt.y];
        }""")
        self.page.mouse.click(*point)
        self.assertEqual(1, self.at(".selected-wire").count())
        self.assertEqual(0, self.at(".node.selected").count())
        self.page.keyboard.press("Backspace")
        changed = self.project()
        self.assertEqual(len(before['nodes']), len(changed['nodes']))
        self.assertEqual({'false':before['nodes'][5]['id']}, changed['nodes'][3]['links'])
        self.page.keyboard.press("Control+z")
        self.assertEqual(before,self.project())
        self.page.keyboard.press("Control+y")
        self.assertEqual(changed,self.project())
        self.page.keyboard.press("Control+z")
        self.click(".node.condition .node-head")
        self.page.keyboard.press("Backspace")
        self.assertEqual(len(before["nodes"])-1, len(self.project()["nodes"]))
        self.assertEqual({}, self.project()['nodes'][2]['links'])
        self.page.keyboard.press("Control+z")
        self.assertEqual(before,self.project())
        self.page.keyboard.press("Control+Shift+z")
        self.assertEqual(0,self.at(".node.condition").count())
        self.page.keyboard.press("Control+z")
        self.page.mouse.click(*point)
        self.page.keyboard.press("Delete")
        self.assertEqual(changed,self.project())
        self.click(".node.condition .node-text")
        self.at("textarea").fill("abcd")
        self.page.keyboard.press("Backspace")
        self.assertEqual("abc",self.at("textarea").input_value())
        self.assertEqual(changed,self.project())

    def test_colors(self):
        self.click("#add-character")
        self.at("[name=name]").fill("Will")
        self.assertEqual(8,self.at('[data-preset]').count())
        self.click(".custom-toggle")
        self.at(".wheel").click(position={"x":106,"y":48})
        self.at(".brightness").press('End')
        color = self.at(".hex").input_value().lower()
        self.assertNotIn(color,self.page.evaluate("Story.palette"))
        self.click("#submit")
        self.page.reload()
        self.assertEqual(color,self.project()["characters"][0]["color"])
        self.click("#cast .character")
        self.assertEqual(color,self.at(".hex").input_value().lower())
        self.at("[data-preset]").last.click()
        self.click("#submit")
        self.assertEqual(self.page.evaluate("Story.palette.at(-1)"),self.project()['characters'][0]['color'])
        self.create("dialogue")
        self.at("select[name=speaker]").select_option("+")
        self.at("[name=character]").fill("Maya")
        self.click(".custom-toggle")
        self.at(".hex").fill("#17234c")
        self.at("textarea").fill("Hello")
        self.click("#submit")
        self.assertEqual("#17234c",self.project()['characters'][1]['color'])
        self.assertIn("Maya",self.at(".node.dialogue").inner_text())

    def test_wire_player_choices_and_exports(self):
        self.blank()
        self.create("start", point=(370,425))
        self.create("choice",point=(625,425))
        self.at("textarea").fill("Any last words?")
        self.at("[name=answer]").nth(0).fill('Show the "seal", quickly')
        self.at("[name=answer]").nth(1).fill("Sneak out")
        self.click("#add-answer")
        self.at("[name=answer]").nth(2).fill("Run")
        self.click("#submit")
        self.create("dialogue",point=(965,290))
        self.at("select[name=speaker]").select_option("+")
        self.at("[name=character]").fill("Keeper")
        self.at("textarea").fill('Pass, friend.\nStay safe.')
        self.click("#submit")
        self.create("dialogue","Stop!",(965,570))
        self.create("end", point=(1240,425))
        self.drag(".start .next",".node.choice .port.in")
        self.click(".node.choice .option0")
        self.at(".node.dialogue .in").first.click()
        self.drag(".node.choice .option2", ".node.dialogue:nth-of-type(4) .in")
        self.drag(".node.dialogue .next",".node.end .in")
        self.drag(".node.dialogue:nth-of-type(4) .next",".node.end .in")
        self.assertEqual(5, self.at("#links g").count())
        self.click(".node.choice .node-text")
        self.at(".remove-answer").nth(1).click()
        self.click("#submit")
        self.click("#preview")
        self.click("[data-pick='0']")
        self.assertIn("Pass, friend", self.at(".preview-card").inner_text())
        self.click("#previous")
        self.click("[data-pick='1']")
        self.assertIn("Stop!", self.at(".preview-card").inner_text())
        self.click("[data-pick='0']")
        self.assertIn("End of conversation", self.at(".preview-card").inner_text())
        self.click("[data-pick='0']")
        script = self.export("txt")
        self.assertIn('1. Show the "seal", quickly -> [3]', script)
        self.assertIn('2. Run -> [5]', script)
        self.assertEqual(script.count("END"), 1)
        table = list(csv.DictReader(io.StringIO(self.export("csv"))))
        self.assertEqual([row['Answer'] for row in table[1:3]], ['Show the "seal", quickly','Run'])
        self.assertEqual([row['Next'] for row in table[1:3]], ['3','5'])
        self.assertEqual(table[3]['Speaker'], "Keeper")
        self.assertEqual(table[3]['Text'], "Pass, friend.\nStay safe.")
        data = self.export("json")
        self.assertEqual(self.project(), json.loads(data))
        self.blank()
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / 'branch.json'
            file.write_text(data, encoding='utf-8')
            self.at("#open-json").set_input_files(file)
            self.at(".node.choice").wait_for()
            self.assertEqual(json.loads(data), self.project())

    def test_group_geometry_and_scoped_export(self):
        self.load_fixture()
        before = self.project()
        x, y = self.center(".frame-head")
        self.drag(".frame-head", (x+22, y-37))
        after = self.project()
        self.assertNotEqual(before,after)
        for old,new in zip(before["nodes"],after["nodes"]):
            self.assertEqual(new['x'] - old['x'], after["nodes"][0]['x'])
            self.assertEqual(new['y'] - old['y'], after["nodes"][0]['y'])
        x, y = self.center(".se")
        self.drag(".se", (x-202,y))
        story = self.project()
        group = story['nodes'][0]
        self.assertLess(group['w'],1000)
        self.assertEqual(after['nodes'][1:],story['nodes'][1:])
        sub = json.loads(self.export('json',group['id']))
        self.assertEqual(sub['name'],group['name'])
        self.assertFalse(any(n['type'] == 'end' for n in sub['nodes']))
        ids = {n['id'] for n in sub['nodes']}
        self.assertTrue(all(t in ids for n in sub['nodes'] for t in n['links'].values()))
        self.click(".frame-head .more")
        self.menu_action("Remove frame")
        self.assertEqual(0,self.at("#frames .node").count())
        self.assertEqual(7,self.at("#cards .node").count())
        self.page.keyboard.press("Control+z")
        self.assertEqual(1,self.at("#frames .node").count())

    def test_create_by_wiring_and_character_edit(self):
        self.blank()
        self.click("#add-start")
        x,y = self.center(".node.start .next")
        self.drag(".node.start .next",(x+200,y+15))
        self.menu_action("Dialogue")
        self.at("textarea").fill("Hi there.")
        self.click("#submit")
        self.assertEqual(1,self.at("#links g").count())
        self.click("[data-action=speaker]")
        self.menu_action("New character")
        self.at("input[name=name]").fill("Alex")
        self.click("#submit")
        self.assertIn("Alex", self.at(".node.dialogue").inner_text())
        self.click("#cast .character")
        self.at("input[name=name]").fill("Kim")
        self.click("#submit")
        self.assertIn("Kim", self.at(".node.dialogue").inner_text())
        self.click(".node.dialogue .more")
        self.menu_action("Delete node")
        self.assertEqual(0,self.at("#links g").count())
        self.page.keyboard.press("Control+z")
        self.assertEqual(1,self.at("#links g").count())

    def test_insert_choice_on_wire(self):
        self.load_fixture()
        before = self.project()
        wire = self.at(".wire-hit").nth(1).bounding_box()
        self.page.mouse.click(wire["x"] + wire["width"]/2, wire["y"] + wire["height"]/2)
        self.menu_action("Insert player choice")
        self.assertEqual(self.at("select[name=destination]").first.input_value(), before["nodes"][3]["id"])
        self.at("select[name=destination]").last.select_option(value=before["nodes"][-1]["id"])
        self.click("#submit")
        nodes = self.project()['nodes']
        self.assertEqual(nodes[2]['links']['next'], nodes[-1]['id'])
        self.assertEqual(nodes[-1]['links'], {"option0":nodes[3]["id"],"option1":nodes[-2]["id"]})
        self.assertGreater(nodes[0]["w"],before["nodes"][0]["w"])
        self.click("#preview")
        self.click("[data-pick='0']")
        self.click("[data-pick='0']")
        self.assertIn("Condition",self.at(".preview-card").inner_text())
        self.click("#previous")
        self.click("[data-pick='1']")
        self.assertIn("End of conversation",self.at(".preview-card").inner_text())
        self.click("#close-dialog")
        self.click("#undo")
        self.assertEqual(before,self.project())

    def test_choice_and_invalid_import(self):
        self.load_fixture(choice=True)
        self.click("#preview")
        self.click("[data-pick='0']")
        self.click("[data-pick='0']")
        self.assertIn("Welcome aboard",self.at(".preview-card").inner_text())
        self.click("#previous")
        self.click("[data-pick='1']")
        self.assertIn("swimming",self.at(".preview-card").inner_text())
        self.click("#close-dialog")
        before = self.project()
        data = self.project()
        data["nodes"][1]["links"]["next"] = "not-a-node"
        self.at("#open-json").set_input_files({
            "name":"test.json","mimeType":"application/json","buffer":json.dumps(data).encode()
        })
        self.at("#toast").filter(has_text="Could not open").wait_for()
        self.assertEqual(before,self.project())

    def test_loop_and_unsafe_text(self):
        self.load_fixture()
        self.page.evaluate("""() => {
          const story = fixture();
          const [a,b] = story.nodes.filter(n => n.type === 'dialogue');
          a.text = '=Formula()';
          b.links.next = a.id;
          window.testStory = Story.validate(story);
        }""")
        self.assertIn("'=Formula()", self.page.evaluate("Story.serialize(testStory,'csv')"))
        self.assertIn("NEXT -> [2]",self.page.evaluate("Story.serialize(testStory,'txt')"))
        self.assertEqual(7,self.page.evaluate("Story.ordered(testStory).length"))
        self.at(".node.dialogue .node-text").first.click()
        value = '<b>Text & "quotes"</b>'
        self.at("textarea").fill(value)
        self.click("#submit")
        self.assertEqual(value,self.at(".node.dialogue .node-text").first.inner_text())

if __name__ == '__main__':
    unittest.main()
