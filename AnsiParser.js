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

function _isEmptyCell(cell) {
    return !cell || (cell.ch === " " && cell.bg === "");
}

function _styleKey(cell) {
    if (!cell) return "";
    return cell.fg + "|" + cell.bg + "|" + (cell.bold ? "1" : "0") + (cell.italic ? "1" : "0") + (cell.underline ? "1" : "0") + (cell.dim ? "1" : "0");
}

function _cellCss(cell, palette) {
    var styles = [];
    if (cell.fg !== "") styles.push("color:" + cell.fg);
    else if (cell.dim) styles.push("color:" + palette[8]);
    if (cell.bg !== "") styles.push("background-color:" + cell.bg);
    if (cell.bold) styles.push("font-weight:700");
    if (cell.italic) styles.push("font-style:italic");
    if (cell.underline) styles.push("text-decoration:underline");
    return styles.join(";");
}

function ansiToRichText(raw, themeObj, useThemeColors) {
    if (!raw || typeof raw !== "string") {
        return { html: "", lineCount: 0, maxCols: 0 };
    }

    var palette = buildPalette(themeObj, useThemeColors);
    var defaultFg = (themeObj && themeObj.text) ? _colorHex(themeObj.text, "#cdd6f4") : "#cdd6f4";

    // Normalize line endings and strip non-CSI terminal protocols (APC/DCS/OSC)
    var cleaned = raw
        .replace(/\r\n/g, "\n")
        .replace(/\x1b_[\s\S]*?\x1b\\/g, "")
        .replace(/\x1bP[\s\S]*?\x1b\\/g, "")
        .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "");

    // Virtual 2D cell grids:
    // - mainGrid stores normal left/top-positioned cells at (row, col)
    // - rightGrid stores cells drawn after fastfetch's right-edge jump (\x1b[9999999C \x1b[<W>D)
    //   indexed by offset from the right anchor so "logo.position": "right" renders cleanly on the right!
    var mainGrid = [];
    var rightGrid = [];
    var rightAnchorMaxOffset = 0;

    function ensureRow(grid, r) {
        while (grid.length <= r) grid.push([]);
        return grid[r];
    }

    var row = 0;
    var col = 0;
    var savedRow = 0;
    var savedCol = 0;
    var inRightPane = false;
    var rightCol = 0; // distance from right anchor (0..rightBack)

    var fg = "";
    var bg = "";
    var bold = false;
    var italic = false;
    var underline = false;
    var dim = false;

    function putChar(glyph) {
        var cell = {
            ch: glyph,
            fg: fg,
            bg: bg,
            bold: bold,
            italic: italic,
            underline: underline,
            dim: dim
        };
        if (inRightPane) {
            var rRow = ensureRow(rightGrid, row);
            if (rightCol >= 0) {
                rRow[rightCol] = cell;
                rightCol++;
                if (rightCol > rightAnchorMaxOffset) rightAnchorMaxOffset = rightCol;
            }
        } else {
            var mRow = ensureRow(mainGrid, row);
            if (col >= 0 && col < 400) {
                mRow[col] = cell;
                col++;
            }
        }
    }

    var i = 0;
    var len = cleaned.length;
    while (i < len) {
        var ch = cleaned.charAt(i);
        if (ch === "\n") {
            row++;
            col = 0;
            inRightPane = false;
            rightCol = 0;
            i++;
            continue;
        }
        if (ch === "\r") {
            col = 0;
            inRightPane = false;
            rightCol = 0;
            i++;
            continue;
        }
        if (ch === "\t") {
            var tabStop = 4 - (col % 4);
            for (var t = 0; t < tabStop; t++) putChar(" ");
            i++;
            continue;
        }
        if (ch === "\x1b" && i + 1 < len && cleaned.charAt(i + 1) === "[") {
            var m = cleaned.slice(i).match(/^\x1b\[([0-9;?]*)([A-Za-z])/);
            if (m) {
                i += m[0].length;
                var paramsStr = m[1] || "";
                var cmd = m[2];

                if (paramsStr.indexOf("?") !== -1) {
                    continue;
                }

                var nums = paramsStr === "" ? [] : paramsStr.split(";").map(function (x) {
                    var v = parseInt(x, 10);
                    return isNaN(v) ? 0 : v;
                });
                var n1 = nums.length > 0 && nums[0] > 0 ? nums[0] : 1;

                if (cmd === "A") { // Cursor Up
                    row = Math.max(0, row - n1);
                } else if (cmd === "B") { // Cursor Down
                    row = Math.min(200, row + n1);
                } else if (cmd === "C") { // Cursor Forward
                    if (n1 >= 999) {
                        // Fastfetch "position": "right" jumps to right edge via \x1b[9999999C
                        inRightPane = true;
                        rightCol = 0;
                    } else if (inRightPane) {
                        rightCol += n1;
                    } else {
                        col = Math.min(400, col + n1);
                    }
                } else if (cmd === "D") { // Cursor Backward
                    if (inRightPane) {
                        // \x1b[9999999C\x1b[16D positions at the start of the right-aligned logo
                        rightCol = 0;
                        if (n1 > rightAnchorMaxOffset) rightAnchorMaxOffset = n1;
                    } else {
                        col = Math.max(0, col - n1);
                    }
                } else if (cmd === "E") { // Cursor Next Line
                    row = Math.min(200, row + n1);
                    col = 0;
                    inRightPane = false;
                } else if (cmd === "F") { // Cursor Previous Line
                    row = Math.max(0, row - n1);
                    col = 0;
                    inRightPane = false;
                } else if (cmd === "G") { // Cursor Horizontal Absolute (1-based)
                    inRightPane = false;
                    col = Math.max(0, n1 - 1);
                } else if (cmd === "H" || cmd === "f") { // Cursor Position (1-based row;col)
                    inRightPane = false;
                    var rPos = nums.length > 0 && nums[0] > 0 ? nums[0] : 1;
                    var cPos = nums.length > 1 && nums[1] > 0 ? nums[1] : 1;
                    row = Math.max(0, Math.min(200, rPos - 1));
                    col = Math.max(0, Math.min(400, cPos - 1));
                } else if (cmd === "s") {
                    savedRow = row;
                    savedCol = col;
                } else if (cmd === "u") {
                    row = savedRow;
                    col = savedCol;
                    inRightPane = false;
                } else if (cmd === "m") { // SGR colors & attributes
                    var codes = nums.length === 0 ? [0] : nums;
                    for (var ci = 0; ci < codes.length; ci++) {
                        var c = codes[ci];
                        if (c === 0) {
                            fg = "";
                            bg = "";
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
                        } else if (c === 49) {
                            bg = "";
                        } else if (c >= 30 && c <= 37) {
                            fg = palette[c - 30];
                        } else if (c >= 90 && c <= 97) {
                            fg = palette[8 + (c - 90)];
                        } else if (c >= 40 && c <= 47) {
                            bg = palette[c - 40];
                        } else if (c >= 100 && c <= 107) {
                            bg = palette[8 + (c - 100)];
                        } else if (c === 38) {
                            if (ci + 2 < codes.length && codes[ci + 1] === 5) {
                                fg = _ansi256Color(codes[ci + 2], palette);
                                ci += 2;
                            } else if (ci + 4 < codes.length && codes[ci + 1] === 2) {
                                fg = "#" + _toHexByte(codes[ci + 2]) + _toHexByte(codes[ci + 3]) + _toHexByte(codes[ci + 4]);
                                ci += 4;
                            }
                        } else if (c === 48) {
                            if (ci + 2 < codes.length && codes[ci + 1] === 5) {
                                bg = _ansi256Color(codes[ci + 2], palette);
                                ci += 2;
                            } else if (ci + 4 < codes.length && codes[ci + 1] === 2) {
                                bg = "#" + _toHexByte(codes[ci + 2]) + _toHexByte(codes[ci + 3]) + _toHexByte(codes[ci + 4]);
                                ci += 4;
                            }
                        }
                    }
                }
                continue;
            }
        }

        // Handle UTF-16 surrogate pairs (Nerd Font extended icons / emoji)
        var codeUnit = cleaned.charCodeAt(i);
        if (codeUnit >= 0xD800 && codeUnit <= 0xDBFF && i + 1 < len) {
            putChar(cleaned.slice(i, i + 2));
            i += 2;
        } else if (codeUnit >= 0x20) {
            putChar(ch);
            i++;
        } else {
            i++;
        }
    }

    // Merge rightGrid onto the right of mainGrid if fastfetch used "position": "right"
    var totalRows = Math.max(mainGrid.length, rightGrid.length);
    if (rightGrid.length > 0 && rightAnchorMaxOffset > 0) {
        var maxMainCol = 0;
        for (var mr = 0; mr < mainGrid.length; mr++) {
            var mLine = mainGrid[mr];
            if (!mLine) continue;
            for (var mc = mLine.length - 1; mc >= 0; mc--) {
                if (!_isEmptyCell(mLine[mc])) {
                    if (mc + 1 > maxMainCol) maxMainCol = mc + 1;
                    break;
                }
            }
        }
        var rightStart = maxMainCol > 0 ? (maxMainCol + 3) : 0;
        for (var rr = 0; rr < rightGrid.length; rr++) {
            var rLine = rightGrid[rr];
            if (!rLine || rLine.length === 0) continue;
            var dst = ensureRow(mainGrid, rr);
            for (var rc = 0; rc < rLine.length; rc++) {
                if (!_isEmptyCell(rLine[rc])) {
                    dst[rightStart + rc] = rLine[rc];
                }
            }
        }
        totalRows = mainGrid.length;
    }

    // Helper: does row have any visible content (non-space glyph OR background color)?
    function rowBounds(rLine) {
        if (!rLine || rLine.length === 0) return { first: -1, last: -1 };
        var first = -1;
        var last = -1;
        for (var c = 0; c < rLine.length; c++) {
            if (!_isEmptyCell(rLine[c])) {
                if (first === -1) first = c;
                last = c;
            }
        }
        return { first: first, last: last };
    }

    var topRow = 0;
    while (topRow < totalRows && rowBounds(mainGrid[topRow]).first === -1) topRow++;
    var botRow = totalRows - 1;
    while (botRow >= topRow && rowBounds(mainGrid[botRow]).first === -1) botRow--;

    if (topRow > botRow) {
        return { html: "", lineCount: 0, maxCols: 0 };
    }

    // Compute shared leading empty columns across all non-empty rows (preserving colored bg squares!)
    var minLead = 9999;
    for (var r1 = topRow; r1 <= botRow; r1++) {
        var b1 = rowBounds(mainGrid[r1]);
        if (b1.first !== -1 && b1.first < minLead) minLead = b1.first;
    }
    if (minLead >= 9999) minLead = 0;

    var htmlLines = [];
    var maxCols = 0;

    for (var r2 = topRow; r2 <= botRow; r2++) {
        var cells = mainGrid[r2] || [];
        var b2 = rowBounds(cells);
        if (b2.last === -1) {
            htmlLines.push("&nbsp;");
            continue;
        }
        var rowLen = (b2.last - minLead) + 1;
        if (rowLen > maxCols) maxCols = rowLen;

        var parts = [];
        var curKey = null;
        var curCss = "";
        var curBuf = "";

        function flushRun() {
            if (!curBuf) return;
            var esc = _escapeHtmlPreserveSpaces(curBuf);
            if (curCss !== "") {
                parts.push('<span style="' + curCss + '">' + esc + "</span>");
            } else {
                parts.push(esc);
            }
            curBuf = "";
        }

        for (var c2 = minLead; c2 <= b2.last; c2++) {
            var cell = cells[c2];
            if (!cell) {
                cell = { ch: " ", fg: "", bg: "", bold: false, italic: false, underline: false, dim: false };
            }
            var k = _styleKey(cell);
            if (k !== curKey) {
                flushRun();
                curKey = k;
                curCss = _cellCss(cell, palette);
            }
            curBuf += cell.ch;
        }
        flushRun();
        htmlLines.push(parts.length > 0 ? parts.join("") : "&nbsp;");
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
