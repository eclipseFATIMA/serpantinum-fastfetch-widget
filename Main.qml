import QtQuick
import Quickshell
import qs.sdk

PluginMain {
    id: root

    readonly property bool canExec: !!(plugin && plugin.permissions && plugin.permissions.has("exec"))
    readonly property int refreshIntervalSec: {
        var v = plugin ? Number(plugin.setting("refreshInterval", 60)) : 60;
        if (isNaN(v) || v < 0) return 60;
        return Math.min(600, Math.round(v));
    }
    readonly property string logoMode: plugin ? String(plugin.setting("logoMode", "auto") || "auto") : "auto"
    readonly property string configPath: plugin ? String(plugin.setting("configPath", "") || "").trim() : ""
    readonly property bool useThemeColors: plugin ? !!plugin.setting("useThemeColors", true) : true
    readonly property string monoFont: {
        var f = plugin ? String(plugin.setting("monoFont", "monospace") || "").trim() : "monospace";
        return f !== "" ? f : "monospace";
    }

    property string rawOutput: ""
    property bool loading: true
    property bool fetching: false
    property bool hasFastfetch: true
    property string errorText: ""
    property string lastUpdated: ""
    property int activeWidgetCount: 0

    property var _life: ({ alive: true })

    function _t(key, fallback) {
        return plugin ? plugin.t(key, fallback) : fallback;
    }

    function _expandHome(p) {
        var s = String(p || "").trim();
        var home = Quickshell.env("HOME") || "";
        if (home !== "") {
            if (s === "~") return home;
            if (s.indexOf("~/") === 0) return home + s.slice(1);
        }
        return s;
    }

    function registerWidget() {
        activeWidgetCount++;
        if (activeWidgetCount === 1) {
            refresh();
        }
    }

    function unregisterWidget() {
        activeWidgetCount = Math.max(0, activeWidgetCount - 1);
    }

    function refresh() {
        if (!plugin || !canExec) {
            loading = false;
            fetching = false;
            rawOutput = "";
            errorText = _t("error.noExec", "Command execution permission is required.");
            return;
        }
        if (fetching) return;
        fetching = true;

        var argv = ["fastfetch", "--pipe", "false"];
        var cfg = _expandHome(configPath);
        if (cfg !== "") {
            argv.push("-c", cfg);
        }
        if (logoMode === "none") {
            argv.push("--logo-type", "none");
        } else if (logoMode === "small") {
            argv.push("--logo-type", "small");
        }

        var guard = _life;
        plugin.exec(argv, function (code, stdout, stderr) {
            if (!guard.alive) return;
            fetching = false;
            loading = false;

            if (code === -1) {
                hasFastfetch = false;
                rawOutput = "";
                errorText = _t("error.notInstalled", "fastfetch is not installed.");
                return;
            }
            if (code !== 0) {
                var detail = (stderr || stdout || "").trim().split("\n")[0];
                errorText = detail !== "" ? detail : _t("error.execFailed", "Could not run fastfetch.");
                return;
            }

            hasFastfetch = true;
            errorText = "";
            rawOutput = String(stdout || "");
            lastUpdated = Qt.formatTime(new Date(), "hh:mm:ss");
        });
    }

    Ipc {
        function refresh() {
            root.refresh();
            return "ok";
        }
    }

    Timer {
        id: refreshTimer
        interval: Math.max(5, root.refreshIntervalSec) * 1000
        repeat: true
        running: root.canExec && root.hasFastfetch && root.refreshIntervalSec > 0 && root.activeWidgetCount > 0
        onTriggered: root.refresh()
    }

    onCanExecChanged: {
        if (!canExec) {
            rawOutput = "";
            errorText = _t("error.noExec", "Command execution permission is required.");
        } else {
            hasFastfetch = true;
            errorText = "";
            if (activeWidgetCount > 0) refresh();
        }
    }

    onLogoModeChanged: if (canExec && activeWidgetCount > 0) refresh()
    onConfigPathChanged: if (canExec && activeWidgetCount > 0) refresh()

    onLoaded: {
        if (activeWidgetCount > 0) refresh();
    }

    onUnloading: {
        _life.alive = false;
        refreshTimer.stop();
    }

    Component.onDestruction: {
        _life.alive = false;
    }
}
