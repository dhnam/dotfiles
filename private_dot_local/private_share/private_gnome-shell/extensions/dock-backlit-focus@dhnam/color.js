// 앱 대표 색을 OKLCH로 바꿔서 밝기(L)를 맞추고 채도(C)에 상한을 둔다. 색상(H)은 그대로 둔다.
// 대표 색은 앱마다 밝기가 크게 달라서(보라는 어둡고 주황은 밝다), 같은 불투명도로 깔면
// 어두운 색은 독 바탕에 묻히고 밝은 색은 튄다. 밝기를 같게 하면 모든 앱이 비슷한 무게로 보인다.
// 변환식: Björn Ottosson, "A perceptual color space for image processing" (OKLab).

function toLinear(c) {
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function fromLinear(c) {
    return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}

function srgbToOklab([r, g, b]) {
    [r, g, b] = [r, g, b].map(c => toLinear(c / 255));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
        0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    ];
}

// 0~1 범위를 벗어나는 값도 그대로 돌려준다. 범위 확인은 호출하는 쪽에서 한다.
function oklabToLinearSrgb([L, a, b]) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
    return [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    ];
}

function inGamut(rgb) {
    return rgb.every(c => c >= -1e-4 && c <= 1 + 1e-4);
}

// L과 H를 유지한 채, sRGB로 표현할 수 있을 때까지 C를 줄인다.
function oklchToSrgb(L, C, h) {
    const at = c => oklabToLinearSrgb([L, c * Math.cos(h), c * Math.sin(h)]);
    let rgb = at(C);
    if (!inGamut(rgb)) {
        let lo = 0, hi = C;
        for (let i = 0; i < 20; i++) {
            const mid = (lo + hi) / 2;
            if (inGamut(at(mid)))
                lo = mid;
            else
                hi = mid;
        }
        rgb = at(lo);
    }
    return rgb.map(c => Math.round(Math.min(1, Math.max(0, fromLinear(c))) * 255));
}

// rgb: [0~255] 세 개. lightness: 목표 L (0~1). maxChroma: C 상한.
export function normalize(rgb, lightness, maxChroma) {
    const [, a, b] = srgbToOklab(rgb);
    const C = Math.min(Math.hypot(a, b), maxChroma);
    return oklchToSrgb(lightness, C, Math.atan2(b, a));
}
