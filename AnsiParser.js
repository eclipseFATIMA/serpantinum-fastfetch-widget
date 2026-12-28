.pragma library

function _colorHex(c, fallback) {
    if (!c) return fallback;
    var s = String(c);
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
    if (/^#[0-9a-fA-F]{8}$/.test(s)) return "#" + s.slice(3);
    return fallback;
}

function buildPalette(themeObj, useThemeColors) {
    if (useThemeColors && themeObj) {
        return [
            _colorHex(themeObj.surface2, "#585b70"), // 0 black
            _colorHex(themeObj.red, "#f38ba8"),      // 1 red
            _colorHex(themeObj.green, "#a6e3a1"),    // 2 green
            _colorHex(themeObj.yellow, "#f9e2af"),   // 3 yellow
            _colorHex(themeObj.blue, "#89b4fa"),     // 4 blue
            _colorHex(themeObj.mauve, "#cba6f7"),    // 5 magenta
            _colorHex(themeObj.teal, "#94e2d5"),     // 6 cyan
            _colorHex(themeObj.text, "#cdd6f4"),     // 7 white
            _colorHex(themeObj.subtext0, "#a6adc8"), // 8 bright black
            _colorHex(themeObj.red, "#f38ba8"),      // 9 bright red
            _colorHex(themeObj.green, "#a6e3a1"),    // 10 bright green
            _colorHex(themeObj.peach, "#fab387"),    // 11 bright yellow
            _colorHex(themeObj.blue, "#89b4fa"),     // 12 bright blue
            _colorHex(themeObj.mauve, "#cba6f7"),    // 13 bright magenta
            _colorHex(themeObj.teal, "#94e2d5"),     // 14 bright cyan
            _colorHex(themeObj.text, "#cdd6f4")      // 15 bright white
        ];
    }
    return [
        "#45475a", "#f38ba8", "#a6e3a1", "#f9e2af",
        "#89b4fa", "#cba6f7", "#94e2d5", "#cdd6f4",
        "#6c7086", "#f38ba8", "#a6e3a1", "#fab387",
        "#89b4fa", "#cba6f7", "#94e2d5", "#ffffff"
    ];
}

function _toHexByte(n) {
    var v = Math.max(0, Math.min(255, Math.round(n)));
    return (v < 16 ? "0" : "") + v.toString(16);
}

function _ansi256Color(idx, palette) {
    var n = Number(idx);
    if (isNaN(n) || n < 0 || n > 255) return "";
    if (n < 16) return palette[n];
    if (n < 232) {
        var c = n - 16;
        var b = c % 6;
        var g = Math.floor(c / 6) % 6;
        var r = Math.floor(c / 36);
        var levels = [0, 95, 135, 175, 215, 255];
        return "#" + _toHexByte(levels[r]) + _toHexByte(levels[g]) + _toHexByte(levels[b]);
    }
    var gray = 8 + (n - 232) * 10;
    return "#" + _toHexByte(gray) + _toHexByte(gray) + _toHexByte(gray);
}

function _escapeHtmlPreserveSpaces(str) {
    var out = "";
    for (var i = 0; i < str.length; i++) {
        var ch = str.charAt(i);
        if (ch === "&") out += "&amp;";
        else if (ch === "<") out += "&lt;";
        else if (ch === ">") out += "&gt;";
        else if (ch === '"') out += "&quot;";
        else if (ch === " ") out += "&nbsp;";
        else out += ch;
    }
    return out;
}

function _visibleWidth(line) {
    var cols = 0;
    for (var i = 0; i < line.length; i++) {
        var code = line.charCodeAt(i);
        // Handle surrogate pairs (astral Unicode / Nerd Font extended glyphs)
        if (code >= 0xD800 && code <= 0xDBFF && i + 1 < line.length) {
            i++;
            cols += 1;
        } else {
            cols += 1;
        }
    }
    return cols;
}

function ansiToRichText(raw, themeObj, useThemeColors) {
    if (!raw || typeof raw !== "string") {
        return { html: "", lineCount: 0, maxCols: 0 };
    }

    var palette = buildPalette(themeObj, useThemeColors);
    var defaultFg = (themeObj && themeObj.text) ? _colorHex(themeObj.text, "#cdd6f4") : "#cdd6f4";

    // Normalize line endings and strip non-SGR terminal protocols (APC/DCS/OSC)
    var cleaned = raw
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "")
        .replace(/\x1b_[\s\S]*?\x1b\\/g, "")
        .replace(/\x1bP[\s\S]*?\x1b\\/g, "")
        .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "");

    var rawLines = cleaned.split("\n");

    // Trim leading/trailing completely empty lines (ignoring ANSI escapes)
    function _stripAllAnsi(s) {
        return s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
    }
    while (rawLines.length > 0 && _stripAllAnsi(rawLines[0]).trim() === "") {
        rawLines.shift();
    }
    while (rawLines.length > 0 && _stripAllAnsi(rawLines[rawLines.length - 1]).trim() === "") {
        rawLines.pop();
    }

    if (rawLines.length === 0) {
        return { html: "", lineCount: 0, maxCols: 0 };
    }

    // Remove shared leading space padding (e.g. logo.padding.left) while keeping exact column alignment
    var minLead = 9999;
    for (var k = 0; k < rawLines.length; k++) {
        var plainL = _stripAllAnsi(rawLines[k]);
        if (plainL.trim() === "") continue;
        var leadM = plainL.match(/^( +)/);
        var leadCnt = leadM ? leadM[1].length : 0;
        if (leadCnt < minLead) minLead = leadCnt;
    }
    if (minLead > 0 && minLead < 9999) {
        for (var k2 = 0; k2 < rawLines.length; k2++) {
            var toDrop = minLead;
            var ln = rawLines[k2];
            var outLn = "";
            var pos = 0;
            while (pos < ln.length && toDrop > 0) {
                if (ln.charAt(pos) === "\x1b" && ln.charAt(pos + 1) === "[") {
                    var endM = ln.slice(pos).match(/^\x1b\[[0-9;?]*[A-Za-z]/);
                    if (endM) {
                        outLn += endM[0];
                        pos += endM[0].length;
                        continue;
                    }
                }
                if (ln.charAt(pos) === " ") {
                    toDrop--;
                    pos++;
                } else {
                    break;
                }
            }
            rawLines[k2] = outLn + ln.slice(pos);
        }
    }

    var fg = "";
    var bold = false;
    var italic = false;
    var underline = false;
    var dim = false;

    var htmlLines = [];
    var maxCols = 0;

    var csiRe = /\x1b\[([0-9;?]*)([A-Za-z])/g;

    for (var li = 0; li < rawLines.length; li++) {
        var line = rawLines[li];
        var outParts = [];
        var plainBuf = "";
        var lastIdx = 0;
        csiRe.lastIndex = 0;

        function pushSegment(seg) {
            if (!seg) return;
            plainBuf += seg;
            var esc = _escapeHtmlPreserveSpaces(seg);
            var styles = [];
            if (fg !== "") styles.push("color:" + fg);
            else if (dim) styles.push("color:" + palette[8]);
            if (bold) styles.push("font-weight:700");
            if (italic) styles.push("font-style:italic");
            if (underline) styles.push("text-decoration:underline");
            if (styles.length > 0) {
                outParts.push('<span style="' + styles.join(";") + '">' + esc + "</span>");
            } else {
                outParts.push(esc);
            }
        }

        var m;
        while ((m = csiRe.exec(line)) !== null) {
            if (m.index > lastIdx) {
                pushSegment(line.slice(lastIdx, m.index));
            }
            lastIdx = csiRe.lastIndex;

            var paramsStr = m[1] || "";
            var cmd = m[2];

            // Cursor forward (\x1b[<n>C) -> n spaces
            if (cmd === "C") {
                var nSpaces = Math.max(1, Math.min(80, parseInt(paramsStr || "1", 10) || 1));
                var sp = "";
                for (var s = 0; s < nSpaces; s++) sp += " ";
                pushSegment(sp);
                continue;
            }

            // SGR color / style sequences (\x1b[...m)
            if (cmd !== "m" || paramsStr.indexOf("?") !== -1) {
                continue;
            }

            var codes = paramsStr === "" ? [0] : paramsStr.split(";").map(function (x) {
                var v = parseInt(x, 10);
                return isNaN(v) ? 0 : v;
            });

            for (var ci = 0; ci < codes.length; ci++) {
                var c = codes[ci];
                if (c === 0) {
                    fg = "";
                    bold = false;
                    italic = false;
                    underline = false;
                    dim = false;
                } else if (c === 1) {
                    bold = true;
                } else if (c === 2) {
                    dim = true;
                } else if (c === 3) {
                    italic = true;
                } else if (c === 4) {
                    underline = true;
                } else if (c === 22) {
                    bold = false;
                    dim = false;
                } else if (c === 23) {
                    italic = false;
                } else if (c === 24) {
                    underline = false;
                } else if (c === 39) {
                    fg = "";
                } else if (c >= 30 && c <= 37) {
                    fg = palette[c - 30];
                } else if (c >= 90 && c <= 97) {
                    fg = palette[8 + (c - 90)];
                } else if (c === 38) {
                    if (ci + 2 < codes.length && codes[ci + 1] === 5) {
                        fg = _ansi256Color(codes[ci + 2], palette);
                        ci += 2;
                    } else if (ci + 4 < codes.length && codes[ci + 1] === 2) {
                        fg = "#" + _toHexByte(codes[ci + 2]) + _toHexByte(codes[ci + 3]) + _toHexByte(codes[ci + 4]);
                        ci += 4;
                    }
                }
            }
        }

        if (lastIdx < line.length) {
            pushSegment(line.slice(lastIdx));
        }

        var visW = _visibleWidth(plainBuf.replace(/\s+$/, ""));
        if (visW > maxCols) maxCols = visW;
        htmlLines.push(outParts.length > 0 ? outParts.join("") : "&nbsp;");
    }

    var body = '<div style="color:' + defaultFg + '; white-space:pre;">' + htmlLines.join("<br/>") + "</div>";
    return {
        html: body,
        lineCount: htmlLines.length,
        maxCols: Math.max(1, maxCols)
    };
}

function samplePreviewRaw() {
    return [
        "                  \x1b[1;34m╭─   user@serpantinum\x1b[0m",
        "                  \x1b[1;34m│ 󰣇  OS \x1b[0m  Arch Linux",
        "      \x1b[1;34m/\\\x1b[0m          \x1b[1;34m│   Ker\x1b[0m  6.14.2-arch1-1",
        "     \x1b[1;34m/  \\\x1b[0m         \x1b[1;36m│   WM \x1b[0m  Hyprland",
        "    \x1b[1;34m/    \\\x1b[0m        \x1b[1;36m│   Sh \x1b[0m  zsh 5.9",
        "   \x1b[1;34m/      \\\x1b[0m       \x1b[1;32m│ 󰏖  Pkg\x1b[0m  842 (pacman)",
        "  \x1b[1;35m/   ,,   \\\x1b[0m      \x1b[1;32m│ 󰅐  Up \x1b[0m  4 hours, 18 mins",
        " \x1b[1;35m/   |  |   \\\x1b[0m     \x1b[1;35m│   CPU\x1b[0m  Ryzen 7 @ 4.70 GHz",
        "\x1b[1;35m/_-''    ''-_\\\x1b[0m    \x1b[1;33m│ 󰍛  RAM\x1b[0m  4.12 GiB / 16.0 GiB",
        "                  \x1b[1;34m╰─ \x1b[31m● \x1b[32m● \x1b[33m● \x1b[34m● \x1b[35m● \x1b[36m●\x1b[0m"
    ].join("\n");
}
