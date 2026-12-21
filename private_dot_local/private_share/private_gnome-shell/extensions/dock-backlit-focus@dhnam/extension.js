// Ubuntu Dock의 "Unity7과 유사한 백라이트" 모양을 바꾼다.
// - 실행 중인 앱: 앱 대표 색의 그라데이션 대신, 대표 색을 평평하고 옅게 깐다.
//   대표 색은 OKLCH에서 밝기를 맞추고 채도에 상한을 둬서, 앱마다 눈에 띄는 정도를 비슷하게 한다 (color.js).
// - 선택된 앱: 바탕을 더 진하게 하고, 같은 색을 더 밝게 한 테두리를 안쪽에 두른다.
//
// Ubuntu Dock은 appIconIndicators.js의 RunningIndicatorBase._enableBacklight()에서
// 아이콘 바탕(_iconContainer)에 인라인 스타일로 그라데이션을 칠한다. 이 클래스는 export되지 않으므로,
// 독에 떠 있는 아이콘의 표시기 객체에서 프로토타입을 찾아 그 함수만 바꿔치기한다.
// 앱이 선택되거나 실행 상태가 바뀌면 Ubuntu Dock이 update()를 부르고, update()가 이 함수를 다시 부른다.
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {normalize} from './color.js';

const DOCK_UUID = 'ubuntu-dock@ubuntu.com';

const FALLBACK_COLOR = '#9a9a9a'; // 아이콘에서 대표 색을 못 뽑았을 때

const RETRY_INTERVAL_MS = 500;
const RETRY_LIMIT = 40;

// 값은 확장 설정(prefs.js)에서 바꾼다. 투명도와 섞는 비율은 퍼센트로 저장한다.
let settings = null;

function parseHex(hex) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex ?? '');
    return m ? m.slice(1).map(h => parseInt(h, 16)) : parseHex(FALLBACK_COLOR);
}

function rgba([r, g, b], alpha) {
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function backlightStyle(palette, focused) {
    const color = parseHex(palette?.original);
    const lightness = settings.get_int('lightness') / 100;
    const maxChroma = settings.get_int('max-chroma') / 100;
    const fill = normalize(color, lightness, maxChroma);
    const radius = settings.get_int('corner-radius');
    const opacity = settings.get_int(focused ? 'focused-fill-opacity' : 'fill-opacity') / 100;
    let style = `border-radius: ${radius}px; background-color: ${rgba(fill, opacity)};`;
    const ringWidth = settings.get_int('ring-width');
    if (focused && ringWidth > 0) {
        // 테두리는 바탕과 같은 색상·채도에서 밝기만 흰색 쪽으로 올린다.
        const lighten = settings.get_int('ring-lighten') / 100;
        const ring = normalize(color, lightness + (1 - lightness) * lighten, maxChroma);
        style += `box-shadow: inset 0 0 0 ${ringWidth}px ${rgba(ring, 1)};`;
    }
    return style;
}

function enableBacklight() {
    const palette = this._dominantColorExtractor._getColorPalette();
    this._source._iconContainer.set_style(backlightStyle(palette, this._source.focused));
}

export default class DockBacklitFocus extends Extension {
    enable() {
        settings = this.getSettings();
        settings.connectObject('changed', () => this._refresh(), this);
        this._cancelled = false;
        this._tries = 0;
        this._start().catch(e => logError(e, this.uuid));
    }

    disable() {
        this._cancelled = true;
        if (this._retryId) {
            GLib.source_remove(this._retryId);
            this._retryId = 0;
        }
        if (this._proto) {
            this._proto._enableBacklight = this._original;
            this._proto = null;
            this._original = null;
            this._refresh();
        }
        this._docking = null;
        settings.disconnectObject(this);
        settings = null;
    }

    async _start() {
        const dock = Main.extensionManager.lookup(DOCK_UUID);
        if (!dock)
            return;
        // Ubuntu Dock이 불러온 것과 같은 URL로 불러와야 같은 모듈(같은 DockManager)을 얻는다.
        const docking = await import(`${dock.dir.get_uri()}/docking.js`);
        if (this._cancelled)
            return;
        this._docking = docking;
        this._tryPatch();
    }

    // 독 아이콘이 아직 없으면(로그인 직후 등) 잠시 뒤 다시 시도한다.
    _tryPatch() {
        this._retryId = 0;
        if (this._cancelled)
            return GLib.SOURCE_REMOVE;

        const proto = this._findProto();
        if (proto) {
            this._proto = proto;
            this._original = proto._enableBacklight;
            proto._enableBacklight = enableBacklight;
            this._refresh();
        } else if (++this._tries < RETRY_LIMIT) {
            this._retryId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, RETRY_INTERVAL_MS,
                () => this._tryPatch());
        } else {
            log(`${this.uuid}: Ubuntu Dock의 백라이트 함수를 찾지 못했습니다`);
        }
        return GLib.SOURCE_REMOVE;
    }

    * _appIcons() {
        // Ubuntu Dock이 아직 켜지지 않았으면 DockManager.getDefault()가 비어 있다.
        const manager = this._docking?.DockManager.getDefault();
        const docks = manager?._allDocks ?? [];
        for (const dock of docks)
            yield* dock.dash?.getAppIcons() ?? [];
    }

    _findProto() {
        for (const icon of this._appIcons()) {
            for (const indicator of icon._indicator?._indicators ?? []) {
                let proto = Object.getPrototypeOf(indicator);
                while (proto && !Object.hasOwn(proto, '_enableBacklight'))
                    proto = Object.getPrototypeOf(proto);
                if (proto)
                    return proto;
            }
        }
        return null;
    }

    _refresh() {
        for (const icon of this._appIcons())
            icon._indicator?.update();
    }
}
