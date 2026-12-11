// Super 키를 혼자 누르면 창 개요(작업 공간 화면) 대신 앱 목록을 연다 (Windows의 시작 메뉴처럼).
// 개요나 앱 목록이 떠 있을 때 다시 누르면 닫는다.
//
// GNOME은 overviewControls.js의 ControlsManager가 global.display의 'overlay-key' 신호에
// Main.overview.toggle()을 연결해 둔다. 그 연결을 끊고 이 확장의 처리기로 바꾼다.
// ControlsManager가 global.display에 connectObject로 건 신호는 overlay-key 하나뿐이다 (GNOME 50).
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Overview from 'resource:///org/gnome/shell/ui/overview.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

export default class SuperOpensAppGrid extends Extension {
    enable() {
        this._a11ySettings = new Gio.Settings({schema_id: 'org.gnome.desktop.a11y.keyboard'});
        global.display.disconnectObject(controls());
        global.display.connectObject('overlay-key', () => {
            if (this._a11ySettings.get_boolean('stickykeys-enable'))
                return;
            if (Main.overview.visible)
                Main.overview.hide();
            else
                Main.overview.showApps();
        }, this);
    }

    disable() {
        global.display.disconnectObject(this);
        this._a11ySettings = null;
        restoreDefault(controls());
    }
}

function controls() {
    return Main.overview._overview.controls;
}

// GNOME 50 overviewControls.js의 원래 처리기를 그대로 옮긴 것 (끌 때 되돌리기용).
// 애니메이션 중에 한 번 더 누르면 다음 단계(앱 목록)로 넘어가고, 아니면 개요를 열고 닫는다.
function restoreDefault(c) {
    global.display.connectObject('overlay-key', () => {
        if (c._a11ySettings.get_boolean('stickykeys-enable'))
            return;
        const {initialState, finalState, transitioning} =
            c._stateAdjustment.getStateTransitionParams();
        const time = GLib.get_monotonic_time() / 1000;
        const timeDiff = time - c._lastOverlayKeyTime;
        c._lastOverlayKeyTime = time;
        const shouldShift = St.Settings.get().enable_animations
            ? transitioning && finalState > initialState
            : Main.overview.visible && timeDiff < Overview.ANIMATION_TIME;
        if (shouldShift)
            c._shiftState(Meta.MotionDirection.UP);
        else
            Main.overview.toggle();
    }, c);
}
