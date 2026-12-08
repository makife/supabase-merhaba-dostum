"""Native launch configuration regression checks; run with Python unittest."""
import plistlib
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

IOS_APP = Path(__file__).resolve().parents[1] / "App"


class SceneConfigurationTests(unittest.TestCase):
    def setUp(self):
        with (IOS_APP / "App/Info.plist").open("rb") as source:
            self.info = plistlib.load(source)
        self.delegate = (IOS_APP / "App/AppDelegate.swift").read_text()

    def test_launch_uses_one_configured_window_scene(self):
        manifest = self.info["UIApplicationSceneManifest"]
        self.assertIs(manifest["UIApplicationSupportsMultipleScenes"], False)
        configs = manifest["UISceneConfigurations"]["UIWindowSceneSessionRoleApplication"]
        self.assertEqual(len(configs), 1)
        self.assertEqual(configs[0]["UISceneDelegateClassName"], "$(PRODUCT_MODULE_NAME).SceneDelegate")
        self.assertEqual(configs[0]["UISceneStoryboardFile"], "Main")
        self.assertNotIn("UIMainStoryboardFile", self.info)

    def test_scene_delegate_is_in_compiled_source(self):
        project = (IOS_APP / "App.xcodeproj/project.pbxproj").read_text()
        self.assertIn("AppDelegate.swift in Sources", project)
        self.assertIn("class SceneDelegate: UIResponder, UIWindowSceneDelegate", self.delegate)
        self.assertIn("var window: UIWindow?", self.delegate)
        tree = ET.parse(IOS_APP / "App/Base.lproj/Main.storyboard")
        controller = tree.find(".//viewController")
        self.assertIsNotNone(controller)
        self.assertEqual(controller.get("customClass"), "CAPBridgeViewController")
        self.assertEqual(tree.getroot().get("initialViewController"), controller.get("id"))

    def test_cold_and_warm_links_forward_to_capacitor(self):
        self.assertIn("forwardURLContexts(connectionOptions.urlContexts)", self.delegate)
        self.assertIn("connectionOptions.userActivities", self.delegate)
        self.assertIn("openURLContexts URLContexts: Set<UIOpenURLContext>", self.delegate)
        self.assertIn("continue userActivity: NSUserActivity", self.delegate)
        self.assertIn("UIApplication.shared, open: context.url, options: options", self.delegate)
        self.assertIn("UIApplication.shared, continue: userActivity, restorationHandler:", self.delegate)
        schemes = self.info["CFBundleURLTypes"][0]["CFBundleURLSchemes"]
        self.assertIn("kelimele", schemes)


if __name__ == "__main__":
    unittest.main()