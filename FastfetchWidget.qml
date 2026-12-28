import QtQuick
import QtQuick.Layouts
import qs.sdk
import qs.reusables
import "AnsiParser.js" as Ansi

Widget {
    id: root

    // Serpantinum binds the widget editor's Opacity slider to `surfaceOpacity`
    // and keeps the widget's overall opacity at 1.0 so text stays 100% opaque!
    property real surfaceOpacity: 1.0

    property bool showBackground: true
    property bool showHeader: false
    property int fontScale: 100

    minWidth: 220
    minHeight: 120
    maxWidth: 1200
    maxHeight: 750
    minAspect: 0.5
    maxAspect: 4.5

    readonly property var mainObj: plugin ? plugin.main : null
    readonly property var themeObj: plugin ? plugin.theme : null
    readonly property bool useThemeColors: mainObj ? !!mainObj.useThemeColors : true
    readonly property string monoFont: mainObj ? String(mainObj.monoFont || "monospace") : "monospace"
    readonly property string errMsg: root.previewMode ? "" : (mainObj ? String(mainObj.errorText || "") : "")
    readonly property bool isLoading: !root.previewMode && (mainObj ? !!mainObj.loading : true)
    readonly property bool isFetching: !root.previewMode && (mainObj ? !!mainObj.fetching : false)
    readonly property string rawOutput: root.previewMode
        ? Ansi.samplePreviewRaw()
        : (mainObj ? String(mainObj.rawOutput || "") : "")

    property bool _registered: false

    function _syncRegistration() {
        var shouldReg = !root.previewMode && root.mainObj !== null;
        if (shouldReg && !_registered) {
            _registered = true;
            root.mainObj.registerWidget();
        } else if (!shouldReg && _registered) {
            _registered = false;
            if (root.mainObj) root.mainObj.unregisterWidget();
        }
    }

    onMainObjChanged: _syncRegistration()
    onPreviewModeChanged: _syncRegistration()
    Component.onCompleted: _syncRegistration()
    Component.onDestruction: {
        if (_registered && root.mainObj) {
            _registered = false;
            root.mainObj.unregisterWidget();
        }
    }

    readonly property var parsed: {
        // Reactively re-render when theme colors change
        if (root.themeObj) {
            void root.themeObj.text;
            void root.themeObj.blue;
            void root.themeObj.mauve;
            void root.themeObj.green;
            void root.themeObj.red;
        }
        return Ansi.ansiToRichText(root.rawOutput, root.themeObj, root.useThemeColors);
    }

    readonly property real pad: Math.max(8, Math.round(Math.min(root.width, root.height) * 0.032))
    readonly property real headerHeight: root.showHeader ? Math.max(20, Math.round(Math.min(26, root.height * 0.12))) : 0
    readonly property real userScale: Math.max(0.7, Math.min(1.4, (Number(root.fontScale) || 100) / 100.0))

    // Tight monospace pixel size estimate so content fills the widget cleanly edge-to-edge
    readonly property real availW: Math.max(40, root.width - root.pad * 2)
    readonly property real availH: Math.max(40, root.height - root.pad * 2 - (root.showHeader ? (root.headerHeight + 4) : 0))
    readonly property real computedFontSize: {
        var cols = Math.max(16, root.parsed.maxCols || 40);
        var rows = Math.max(4, root.parsed.lineCount || 10);
        var byW = root.availW / (cols * 0.52);
        var byH = root.availH / (rows * 1.12);
        return Math.max(8, Math.min(44, Math.min(byW, byH) * root.userScale));
    }

    readonly property real effectiveBgAlpha: {
        if (!root.showBackground || !root.themeObj) return 0.0;
        var themeAlpha = root.themeObj.elementOpacity !== undefined ? root.themeObj.elementOpacity : 1.0;
        return Math.max(0.0, Math.min(1.0, themeAlpha * root.surfaceOpacity));
    }

    Rectangle {
        id: bgContainer
        readonly property Item glassBackdropItem: (root.showBackground && root.surfaceOpacity > 0.01) ? widgetBlur : null
        anchors.fill: parent
        radius: root.themeObj ? root.themeObj.borderRadius : 12
        color: {
            if (!root.showBackground || root.surfaceOpacity <= 0.005) return "transparent";
            if (!root.themeObj) return Qt.rgba(0.118, 0.118, 0.180, root.surfaceOpacity);
            return Qt.rgba(root.themeObj.surface0.r, root.themeObj.surface0.g, root.themeObj.surface0.b, root.effectiveBgAlpha);
        }
        clip: true

        WallpaperBlur {
            id: widgetBlur
            z: -1
            anchors.fill: parent
            visible: root.showBackground && root.surfaceOpacity > 0.005
            surfaceEnabled: root.showBackground && root.surfaceOpacity > 0.005
            opacity: root.surfaceOpacity
            radius: parent.radius
        }

        ColumnLayout {
            anchors.fill: parent
            anchors.margins: root.pad
            spacing: 4

            // Optional compact header
            RowLayout {
                visible: root.showHeader
                Layout.fillWidth: true
                Layout.preferredHeight: root.headerHeight
                spacing: 6

                PluginIcon {
                    text: root.errMsg !== "" ? "󰀦" : "󰆍"
                    font.pixelSize: Math.max(12, Math.min(17, Math.round(root.headerHeight * 0.72)))
                    color: root.errMsg !== ""
                        ? (root.themeObj ? root.themeObj.red : "#f38ba8")
                        : (root.themeObj ? root.themeObj.blue : "#89b4fa")
                }

                PluginText {
                    Layout.fillWidth: true
                    text: plugin ? plugin.t("widget.name", "Fastfetch") : "Fastfetch"
                    textFormat: Text.PlainText
                    font.pixelSize: Math.max(11, Math.min(14, Math.round(root.headerHeight * 0.58)))
                    font.bold: true
                    elide: Text.ElideRight
                }

                PluginIconButton {
                    visible: !root.previewMode && !root.editing
                    icon: "󰑐"
                    size: Math.max(20, Math.round(root.headerHeight))
                    iconFontSize: Math.max(11, Math.round(root.headerHeight * 0.56))
                    enabled: !root.isFetching
                    opacity: enabled ? 1.0 : 0.45
                    accentColor: root.themeObj ? root.themeObj.surface1 : "#45475a"
                    textColor: root.themeObj ? root.themeObj.text : "#cdd6f4"
                    onClicked: if (root.mainObj) root.mainObj.refresh()
                }
            }

            // Error or Loading state
            Item {
                Layout.fillWidth: true
                Layout.fillHeight: true
                visible: root.errMsg !== "" || (root.isLoading && root.parsed.html === "")

                ColumnLayout {
                    anchors.centerIn: parent
                    width: parent.width
                    spacing: 6

                    PluginIcon {
                        Layout.alignment: Qt.AlignHCenter
                        text: root.errMsg !== "" ? "󰀦" : "󰆍"
                        font.pixelSize: Math.max(18, Math.min(28, Math.round(root.height * 0.14)))
                        color: root.errMsg !== ""
                            ? (root.themeObj ? root.themeObj.red : "#f38ba8")
                            : (root.themeObj ? root.themeObj.subtext0 : "#a6adc8")
                    }

                    PluginText {
                        Layout.fillWidth: true
                        horizontalAlignment: Text.AlignHCenter
                        wrapMode: Text.WordWrap
                        text: root.errMsg !== ""
                            ? root.errMsg
                            : (plugin ? plugin.t("widget.loading", "Running fastfetch...") : "Running fastfetch...")
                        textFormat: Text.PlainText
                        font.pixelSize: Math.max(10, Math.min(13, Math.round(root.height * 0.06)))
                        color: root.errMsg !== ""
                            ? (root.themeObj ? root.themeObj.red : "#f38ba8")
                            : (root.themeObj ? root.themeObj.subtext0 : "#a6adc8")
                    }
                }
            }

            // Rendered Fastfetch terminal output (strictly auto-fitted, never overflows)
            Item {
                id: termArea
                Layout.fillWidth: true
                Layout.fillHeight: true
                visible: root.errMsg === "" && root.parsed.html !== ""
                clip: true

                readonly property real fitScale: {
                    var tw = Math.max(1, fetchTxt.implicitWidth);
                    var th = Math.max(1, fetchTxt.implicitHeight);
                    return Math.min(1.0, termArea.width / tw, termArea.height / th);
                }

                Text {
                    id: fetchTxt
                    anchors.centerIn: parent
                    text: root.parsed.html
                    textFormat: Text.RichText
                    font.family: root.monoFont
                    font.pixelSize: Math.round(root.computedFontSize)
                    lineHeight: 1.08
                    color: root.themeObj ? root.themeObj.text : "#cdd6f4"
                    renderType: Text.NativeRendering
                    scale: termArea.fitScale
                    transformOrigin: Item.Center
                }

                MouseArea {
                    anchors.fill: parent
                    enabled: !root.previewMode && !root.editing
                    cursorShape: Qt.PointingHandCursor
                    onClicked: if (root.mainObj) root.mainObj.refresh()
                }
            }
        }
    }
}
