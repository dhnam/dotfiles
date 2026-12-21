// 확장 설정 창. 각 값은 GSettings 키에 바로 묶여 있어서, 바꾸면 독에 곧바로 반영된다.
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

function spinRow(settings, key, title, subtitle, upper) {
    const row = new Adw.SpinRow({
        title,
        subtitle,
        adjustment: new Gtk.Adjustment({lower: 0, upper, step_increment: 1, page_increment: 5}),
    });
    settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

export default class DockBacklitFocusPrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();

        const color = new Adw.PreferencesGroup({
            title: '색',
            description: '앱 대표 색의 색상은 그대로 두고, 밝기와 채도를 모든 앱에서 맞춥니다 (OKLCH).',
        });
        color.add(spinRow(settings, 'lightness',
            '밝기', '모든 앱 색을 이 밝기로 맞춥니다 (%)', 100));
        color.add(spinRow(settings, 'max-chroma',
            '채도 상한', '이보다 진한 색은 이 채도로 낮춥니다 (OKLCH C × 100)', 37));
        page.add(color);

        const backlight = new Adw.PreferencesGroup({title: '바탕'});
        backlight.add(spinRow(settings, 'fill-opacity',
            '실행 중인 앱 불투명도', '아이콘 바탕에 까는 앱 색의 진하기 (%)', 100));
        backlight.add(spinRow(settings, 'focused-fill-opacity',
            '선택된 앱 불투명도', '선택된 앱의 바탕 진하기 (%)', 100));
        backlight.add(spinRow(settings, 'corner-radius',
            '모서리 둥글기', '바탕 모서리의 반지름 (px)', 32));
        page.add(backlight);

        const ring = new Adw.PreferencesGroup({title: '선택된 앱 테두리'});
        ring.add(spinRow(settings, 'ring-width',
            '두께', '0이면 테두리를 그리지 않습니다 (px)', 8));
        ring.add(spinRow(settings, 'ring-lighten',
            '밝기', '바탕 색에서 흰색 쪽으로 밝기를 올리는 정도. 0이면 바탕 색 그대로, 100이면 흰색 (%)', 100));
        page.add(ring);

        window.add(page);
    }
}
