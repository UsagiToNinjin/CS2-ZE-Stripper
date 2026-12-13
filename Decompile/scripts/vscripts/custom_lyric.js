import { Entity, Instance, Entities, Console } from "cs_script/point_script";

const LAYOUT_NAME = "custom_lyric_hud";
const VAR_TEXT = "gt_text";

const X_MIN = 0, X_MAX = 100;
const Y_MIN = 0, Y_MAX = 100;
const SIZE_MIN = 8, SIZE_MAX = 96;
const BR_MIN = 50, BR_MAX = 300, BR_STEP = 5;
const FADE_MIN_MS = 50, FADE_MAX_MS = 3000, FADE_STEP_MS = 50;
const COLOR_LEVELS = [0, 32, 64, 96, 128, 160, 192, 224, 255];

const FONT = {
    CAMBRIA: "gt-f-cambria",
    STRATUM: "gt-f-stratum",
    STRATUM_MONO: "gt-f-stratum-mono",
    STRATUM_MONO_BOLD: "gt-f-stratum-mono-bold",
    ARIAL: "gt-f-arial",
    ARIAL_BLACK: "gt-f-arial-black",
    CONSOLAS: "gt-f-consolas",
    YAHEI: "gt-f-yahei",
    YAHEI_LEGACY: "gt-f-yahei-legacy",
    KAITI: "gt-f-kaiti",
};

function Clamp(v, lo, hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
}

function SnapInt(name, raw, lo, hi) {
    return Math.round(Clamp(typeof raw === "number" ? raw : lo, lo, hi));
}

function SnapChannel(name, raw) {
    const n = Math.round(Clamp(typeof raw === "number" ? raw : 0, 0, 255));
    let best = COLOR_LEVELS[0];

    for (const lv of COLOR_LEVELS) {
        if (Math.abs(lv - n) < Math.abs(best - n)) best = lv;
    }
    return best;
}

function ParseColor(src) {
    let r = 255, g = 255, b = 255;

    if (typeof src === "string") {
        const hex = src.split("#").join("").trim();
        if (hex.length >= 6) {
            r = parseInt(hex.slice(0, 2), 16);
            g = parseInt(hex.slice(2, 4), 16);
            b = parseInt(hex.slice(4, 6), 16);
        }
    } else if (src && typeof src === "object") {
        if (src.r !== undefined) {
            r = src.r; g = src.g; b = src.b;
        } else if (src.R !== undefined) {
            r = src.R; g = src.G; b = src.B;
        } else if (src.length >= 3) {
            r = src[0]; g = src[1]; b = src[2];
        }
    }

    return {
        r: SnapChannel("color.r", r),
        g: SnapChannel("color.g", g),
        b: SnapChannel("color.b", b),
    };
}

function SnapBrightness(raw) {
    const mul = typeof raw === "number" ? raw : 1;
    const want = Math.round((mul * 100) / BR_STEP) * BR_STEP;
    return Clamp(want, BR_MIN, BR_MAX);
}

function SnapFadeMs(name, rawSec) {
    const ms = Math.round(((typeof rawSec === "number" ? rawSec : 0) * 1000) / FADE_STEP_MS) * FADE_STEP_MS;
    return Clamp(ms, FADE_MIN_MS, FADE_MAX_MS);
}

function XClass(n) { return "gt-x" + n; }
function YClass(n) { return "gt-y" + n; }
function SizeClass(px) { return "gt-s" + px; }
function RgbClass(c) { return "gt-rgb" + c.r + "-" + c.g + "-" + c.b; }
function BrightClass(v) { return "gt-br" + v; }
function InClass(ms) { return "gt-in" + ms; }
function OutClass(ms) { return "gt-out" + ms; }

const DEFAULT_LYRIC_COLOR = { r: 128, g: 192, b: 255 };

let layout = null;

function GetLayout(quiet) {
    if (layout instanceof Entity && layout.IsValid())
        return layout;

    layout = Entities.FindByName(LAYOUT_NAME)[0];
    return layout;
}

function SwapClass(l, panelId, oldClass, newClass) {
    if (oldClass === newClass)
        return;

    if (newClass) l.SetHasClass(panelId, newClass, true);
    if (oldClass) l.SetHasClass(panelId, oldClass, false);
}

const MAX_LYRIC_CELLS = 50;

const LYRIC_WRAP_ID = "ly_wrap";
const LYRIC_BOX_ID = "ly_box";
const LYRIC_TOP_ID = "ly_top";
const LYRIC_ROW_ID = "ly_row";
const LYRIC_TRANSLATION_ID = "ly_translation";

const LYRIC_GONE_CLASS = "gt-lyr-gone";
const VAR_RUBY = "gt_ruby";
const VAR_CHAR = "gt_char";
const VAR_TRANSLATION = "gt_translation";

let activeLyricLine = null;
const lyricPlayerOverrides = [];
const playerLyricDisabled = {};

const RUBY_MIN_PX = 2, RUBY_MAX_PX = 48;
const RUBY_GAP_MAX_PX = 12;
const RubyFontClass = (px) => "gt-rbf" + px;
const RubyScaleClass = (pct) => "gt-rbs" + pct;
const RubyCellWidthClass = (size) => "gt-rbw" + size;
const RubyGapClass = (px) => "gt-rbgap" + px;
const LyricCellId = (i) => "lyc" + i;
const LyricRubyId = (i) => "lyrb" + i;
const LyricBaseId = (i) => "lybs" + i;
const LyricRubyBoxId = (i) => "lyr" + i;

// 한국어,로마자,번역
const LYRIC_DEFAULTS_KO = {
    language: "ko",
	x: 50, y: 79, size: 44, sub: 0,
	brightness: 1.5, font: FONT.STRATUM_MONO_BOLD,
	hold: 0, fadeIn: 0.5, fadeOut: 0.25, ruby: 50, gap: 0,
};

// 日本語,振り仮名,ロマ字,翻訳
const LYRIC_DEFAULTS_JA = {
    language: "ja",
	x: 50, y: 79, size: 44, sub: 0,
	brightness: 1.5, font: FONT.STRATUM_MONO_BOLD,
	hold: 0, fadeIn: 0.5, fadeOut: 0.25, ruby: 50, gap: 0,
};

// 中文,拼音,罗马字,翻译
const LYRIC_DEFAULTS_CH = {
    language: "ch",
	x: 50, y: 79, size: 44, sub: 0,
	brightness: 1.5, font: FONT.STRATUM_MONO_BOLD,
	hold: 0, fadeIn: 0.5, fadeOut: 0.25, ruby: 50, gap: 0,
};

// English,Translation
const LYRIC_DEFAULTS_EN = {
    language: "en",
	x: 50, y: 83, size: 44, sub: 0,
	brightness: 1.5, font: FONT.STRATUM_MONO_BOLD,
	hold: 0, fadeIn: 0.5, fadeOut: 0.25, ruby: 50, gap: 0,
};

const LYRICS_MAP = {
    ze_minecraft_sakura: () => {
        Entities.FireInput({
            name: "inmyroom1",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_inmyroom>0.0>1",
            delay: 0.0
        });
        Entities.FireInput({
            name: "Good_Dream",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_good_dream>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "Sunny_Rain",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_sunny_rain>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "Aurora_VIP",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_aurora_vip>0.0>1",
            delay: 0.0,
        });
    },
    ze_ffxiv_great_gubal_library: () => {
        Entities.FireInput({
            name: "Hard_Music_1",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_z>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "Hard_Music_2",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_stop>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "Hard_Music_3",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_reaper>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "Extreme_Music_1",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_cage>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "Extreme_Music_2",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_stop>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "Extreme_Music_4",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_sini>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "Extreme_Music_5",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_gold>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "Viod_Music_1",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_bloody_f8>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "Viod_Music_3",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_lilas>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "Viod_Music_6",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_kokoro_ari>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "Viod_TP",
            input: "AddOutput",
            value: "OnStartTouch>custom_lyric_script>RunScriptInput>lyric_stop>0.0>1",
            delay: 0.0,
        });
    },
    ze_bh3rd_nagazoracity_z: () => {
        Entities.FireInput({
            name: "ZM_BGM",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_dacapo>0.0>1",
            delay: 0.0,
        });
    },
    ze_purification_a1: () => {
        Entities.FireInput({
            name: "burn",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_burn>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "hui",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_kai>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "s3_par_gc*",
            input: "Kill",
            delay: 0.0,
        });
    },
    ze_amdaporkeep: () => {
        Entities.FireInput({
            name: "Music_Savage_1",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_black_tar>0.0>1",
            delay: 1.0,
        });
        Entities.FireInput({
            name: "Music_Savage_1_2",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_everlasting>0.0>1",
            delay: 1.0,
        });
        Entities.FireInput({
            name: "Music_Savage_2",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_stop>0.0>1",
            delay: 1.0,
        });
        Entities.FireInput({
            name: "Music_Savage_4",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_collage>0.0>1",
            delay: 1.0,
        });
        Entities.FireInput({
            name: "Music_Extreme_2",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_melt>0.0>1",
            delay: 1.0,
        });
        Entities.FireInput({
            name: "Music_Extreme_5",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_scapegoat>0.0>1",
            delay: 1.0,
        });
        Entities.FireInput({
            name: "Music_Omega_1",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_black_bullet>0.0>1",
            delay: 1.0,
        });
        Entities.FireInput({
            name: "Music_Omega_1_2",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_keshin>0.0>1",
            delay: 1.0,
        });
        Entities.FireInput({
            name: "Music_Omega_2",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_alive>0.0>1",
            delay: 1.0,
        });
        Entities.FireInput({
            name: "Music_Omega_3",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_stop>0.0>1",
            delay: 1.0,
        });
        Entities.FireInput({
            name: "Music_Omega_4",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_provant>0.0>1",
            delay: 6.0,
        });
        Entities.FireInput({
            name: "Music_Omega_4_2",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_reawaker>0.0>1",
            delay: 6.0,
        });
        Entities.FireInput({
            name: "Music_ZM",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_soragoto>0.0>1",
            delay: 1.0,
        });
    },
    ze_starlight_revue_cs2: () => {
        Entities.FireInput({
            name: "lv3_music_1",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_re_create>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "lv3_music_3",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_stop>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "lv3_music_3",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_koi>0.02>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "lv3_music_6",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_haru>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "lv4_music_1",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_aoi>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "lv4_music_2",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_iwantyou>0.0>1",
            delay: 0.0,
        });
    },
    ze_incident_seasons: () => {
        Entities.FireInput({
            name: "sound_s4_3",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_nameless>0.0>1",
            delay: 0.0,
        });
        Entities.FireInput({
            name: "sound_rtv",
            input: "AddOutput",
            value: "SoundEventGuid>custom_lyric_script>RunScriptInput>lyric_nameless_ext>0.02>1",
            delay: 0.0,
        });
    }
};

for (const [group, callback] of Object.entries(LYRICS_MAP)) {
    Instance.OnScriptInput(group, callback);
}

const LYRICS = {
	lyric_inmyroom: {
        message: "♪ MUSIC [ キツネDJ : In My Room ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
			    t: "dekakenaide ALL DAY IN MY ROOM\n出(で)かけないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't go out, ALL DAY IN MY ROOM",
			        ch: "别出门，整天待在我的房间里",
			        ko: "나가지 마, 하루 종일 내 방에서",
			    },
			    d: 0.0
			},
			{
			    t: "narasanaide ALL DAY IN MY ROOM\n鳴(な)らさないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't let it ring, ALL DAY IN MY ROOM",
			        ch: "别让它响，整天待在我的房间里",
			        ko: "울리지 마, 하루 종일 내 방에서",
			    },
			    d: 2.6
			},
			{
			    t: "shaberanaide ALL DAY IN MY ROOM\n喋(しゃべ)らないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't talk, ALL DAY IN MY ROOM",
			        ch: "别说话，整天待在我的房间里",
			        ko: "말하지 마, 하루 종일 내 방에서",
			    },
			    d: 5.3
			},
			{
			    t: "hitori kiri de isasete yone\n一人(ひとり)きりで居(い)させてよね",
			    tr: {
			        en: "Just let me be alone, okay?",
			        ch: "就让我一个人待着嘛，好不好？",
			        ko: "그냥 나 혼자 있게 해 줘, 응?",
			    },
			    d: 7.9
			},
			{
                t: "A- nemuritai kara ni komoritai\nあー眠(ねむ)りたい殻(から)に篭(こも)りたい",
                tr: {
                    en: "Ah, I just wanna curl up and hide inside my shell of sleep",
                    ch: "啊，好想蜷缩起来，躲进沉睡的壳里",
                    ko: "아, 잠의 껍데기 속에 웅크리고 틀어박히고 싶어",
                },
                d: 11.6
            },
			{
			    t: "keitai no aramu ga yamanai\n携帯(けいたい)のアラームが止(や)まない",
			    tr: {
			        en: "My phone alarm just won't stop",
			        ch: "手机闹钟响个不停",
			        ko: "휴대폰 알람이 도무지 멈추질 않아",
			    },
			    d: 14.3
			},
			{
			    t: "nourukku de kesu ore wa beteran\nノールックで消(け)す俺(おれ)はベテラン",
			    tr: {
			        en: "I turn it off without looking; I'm a pro",
			        ch: "我闭着眼都能关掉，早就是老手了",
			        ko: "쳐다보지도 않고 끄는 난 베테랑이지",
			    },
			    d: 16.9
			},
			{
			    t: "Wait, oh wait, oh wait, oh wait",
                translationMode: "en",
			    tr: {
			        ja: "待って、ああ待って、ああ待って、ああ待って",
			        ch: "等等，哦等等，哦等等，哦等等",
			        ko: "잠깐, 오 잠깐, 오 잠깐, 오 잠깐",
			    },
			    d: 19.3
			},
			{
			    t: "A- mou nani mo suru ki okinai\nあーもう何(なに)もする気(き)起(お)きない",
			    tr: {
			        en: "Ah, I don't feel like doing anything anymore",
			        ch: "啊，我已经什么都不想做了",
			        ko: "아, 이제 아무것도 할 기분이 안 들어",
			    },
			    d: 22.3
			},
			{
			    t: "geimu ni kakin shisugita mitai\nゲームに課(か)金(きん)しすぎたみたい",
			    tr: {
			        en: "Looks like I spent way too much on the game",
			        ch: "看来我在游戏里氪金氪得太多了",
			        ko: "게임에 돈을 너무 많이 쓴 것 같아",
			    },
			    d: 25.0
			},
			{
			    t: "mokkai beddo ni tsutsumari daibu\nもっかいベッドに包(つつ)まりダイブ",
			    tr: {
			        en: "Diving back under the covers once again",
			        ch: "再一次钻进被窝里",
			        ko: "다시 한번 이불 속으로 다이브",
			    },
			    d: 27.6
			},
			{
                t: "Wait, oh wait, oh wait, oh wait",
                translationMode: "en",
                tr: {
                    ja: "待って、ああ待って、ああ待って、ああ待って",
                    ch: "等等，哦等等，哦等等，哦等等",
                    ko: "잠깐, 오 잠깐, 오 잠깐, 오 잠깐"
                },
                d: 30.2
            },
			{
			    t: "kyou ohiru kara ranchi no yotei\n今日(きょう)お昼(ひる)からランチの予(よ)定(てい)",
			    tr: {
			        en: "I had lunch plans for this afternoon",
			        ch: "今天中午本来约好了吃午饭",
			        ko: "오늘 점심에는 약속이 있었는데",
			    },
			    d: 33.0
			},
			{
			    t: "yakusoku shiteta kedo sude ni too late oh\n約束(やくそく)してたけど既(すで)に too late oh",
			    tr: {
			        en: "We had plans, but it's already too late, oh",
			        ch: "虽然约好了，可现在已经太迟了，oh",
			        ko: "약속은 했지만 이미 너무 늦었어, oh",
			    },
			    d: 34.9,
			},
			{
			    t: "nariyamanai ringin' my bell\n鳴(な)りやまない ringin′ my bell",
			    tr: {
			        en: "My phone keeps ringing, ringing my bell",
			        ch: "铃声响个不停，一直在响",
			        ko: "벨이 계속 울려, 멈추지 않고",
			    },
			    d: 38.4,
			},
			{
			    t: "tameiki ga heya ni hirogaru\nため息(いき)が部屋(へや)に広(ひ)がる",
			    tr: {
			        en: "Sighs spread throughout the room",
			        ch: "叹息声弥漫了整个房间",
			        ko: "한숨이 방 안에 퍼져 나가",
			    },
			    d: 40.3
			},
			{
			    t: "kou nattemo doujinai\nこうなっても動(どう)じない",
			    tr: {
			        en: "Even so, I don't lose my cool",
			        ch: "即使变成这样，我也不为所动",
			        ko: "이렇게 돼도 난 동요하지 않아",
			    },
			    d: 43.7,
			},
			{
			    t: "Uber yondemo haya anime zanmai\nUber 呼(よ)んでもはやアニメ三昧(ざんまい)",
			    tr: {
			        en: "Even after ordering Uber, I'm already lost in anime",
			        ch: "叫了 Uber，接下来也只顾着看动画",
			        ko: "우버를 불러 놓고는 온통 애니 삼매경",
			    },
			    d: 45.7,
			},
			{
			    t: "sou senobi wa shinaiyo doushindai no\nそう背伸(せの)びはしないよ 等身大(どうしんだい)の",
			    tr: {
			        en: "Yeah, I won't pretend to be someone I'm not—the real me",
			        ch: "没错，我不会逞强，就做最真实的自己",
			        ko: "그래, 무리해서 꾸미진 않을래, 있는 그대로의",
			    },
			    d: 48.2,
			},
			{
			    t: "ore ore ore\n俺(おれ) 俺(おれ) 俺(おれ)",
			    tr: {
			        en: "\"Me,\" \"me,\" \"me\"",
			        ch: "「我」「我」「我」",
			        ko: "「나」「나」「나」",
			    },
			    d: 51.2
			},
			{
			    t: "dekakenaide ALL DAY IN MY ROOM\n出(で)かけないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't go out, all day in my room",
			        ch: "别出门，整天待在我的房间里",
			        ko: "나가지 마, 하루 종일 내 방에서",
			    },
			    d: 53.2
			},
			{
			    t: "narasanaide ALL DAY IN MY ROOM\n鳴(な)らさないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't let it ring, all day in my room",
			        ch: "别让它响，整天待在我的房间里",
			        ko: "울리지 마, 하루 종일 내 방에서",
			    },
			    d: 55.9
			},
			{
			    t: "shaberanaide ALL DAY IN MY ROOM\n喋(しゃべ)らないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't talk, all day in my room",
			        ch: "别说话，整天待在我的房间里",
			        ko: "말하지 마, 하루 종일 내 방에서",
			    },
			    d: 58.4
			},
			{
			    t: "hitori kiri de isasete yone\n一人(ひとり)きりで居(い)させてよね",
			    tr: {
			        en: "Just let me be alone, okay?",
			        ch: "就让我一个人待着嘛，好不好？",
			        ko: "그냥 나 혼자 있게 해 줘, 응?",
			    },
			    d: 61.3
			},
            {
			    t: "modoranaide ALL DAY IN MY ROOM\n戻(もど)らないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't come back, all day in my room",
			        ch: "别回来，整天待在我的房间里",
			        ko: "돌아오지 마, 하루 종일 내 방에서",
			    },
			    d: 64.3
			},
            {
			    t: "sagasanaide ALL DAY IN MY ROOM\n探(さが)さないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't look for me, all day in my room",
			        ch: "别找我，整天待在我的房间里",
			        ko: "날 찾지 마, 하루 종일 내 방에서",
			    },
			    d: 66.8
			},
            {
			    t: "sawaranaide ALL DAY IN MY ROOM\n触(さわ)らないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't touch me, all day in my room",
			        ch: "别碰我，整天待在我的房间里",
			        ko: "날 건드리지 마, 하루 종일 내 방에서",
			    },
			    d: 69.3
			},
            {
			    t: "hitori kiri de isasete yone\n一人(ひとり)きりで居(い)させてよね",
			    tr: {
			        en: "Just let me be alone, okay?",
			        ch: "就让我一个人待着嘛，好不好？",
			        ko: "그냥 나 혼자 있게 해 줘, 응?",
			    },
			    d: 71.9
			},
            {
			    t: "aa korya mata botti dane\nあぁこりゃまたボッチだね",
			    tr: {
			        en: "Ah, here I am all alone again",
			        ch: "啊，看来我又是一个人了",
			        ko: "아, 이거 또 혼자 신세네",
			    },
			    d: 75.8
			},
            {
			    t: "mata butti de buttito okko dane\nまたブッチでプチっとオッコだね",
			    tr: {
			        en: "I bail again, then get a little worked up",
			        ch: "又一次放人鸽子，心里还莫名有点火大",
			        ko: "또 약속을 펑크 내고는 괜히 살짝 발끈하네",
			    },
			    d: 77.7
			},
            {
			    t: "demo heya kara derenai\nでも部屋(へや)から出(で)れない",
			    tr: {
			        en: "But I just can't leave my room",
			        ch: "可我就是走不出房间",
			        ko: "하지만 방 밖으로는 나갈 수가 없어",
			    },
			    d: 80.4
			},
            {
			    t: "bikkumausu yurushite kurenakya\nビックマウス許(ゆる)してくれなきゃ",
			    tr: {
			        en: "You've gotta forgive me for all that big talk",
			        ch: "你得原谅我之前那些夸夸其谈",
			        ko: "허풍 떤 거 용서해 주지 않으면",
			    },
			    d: 81.9
			},
            {
			    t: "bureikuappu daze\nブレイクアップだぜ",
			    tr: {
			        en: "Guess it's a breakup",
			        ch: "这下算是彻底闹掰了",
			        ko: "이제 관계는 끝장이라구",
			    },
			    d: 84.2
			},
            {
			    t: "hitorigoto saifa mugen rupu de\n独(ひと)り言(ごと)サイファー無(む)限(げん)ループで",
			    tr: {
			        en: "Stuck in an endless cypher of talking to myself",
			        ch: "自言自语的说唱接龙，陷入无限循环",
			        ko: "혼잣말 사이퍼가 끝없이 반복되고",
			    },
			    d: 86.9
			},
            {
			    t: "tsuzuku like a mashingantouku no\n続(つづ)くlike a マシンガントークの",
			    tr: {
			        en: "It goes on like a machine-gun monologue",
			        ch: "像机关枪似的滔滔不绝",
			        ko: "기관총처럼 쏟아지는 말은 계속되고",
			    },
			    d: 89.2
			},
            {
			    t: "otomo niwa sou my hapitan to\nお供(とも)にはそう my ハピーターンと",
			    tr: {
			        en: "With my Happy Turn snacks for company",
			        ch: "陪着我的，还有 Happy Turn 零食",
			        ko: "곁에는 그래, 해피턴 과자와",
			    },
			    d: 91.6
			},
            {
			    t: "tsumetai ocha de kessekisaiban\n冷(つめ)たいお茶(ちゃ)で欠席裁判(けっせきさいばん)",
			    tr: {
			        en: "Sipping cold tea, judging them in absentia",
			        ch: "喝着冷茶，背着人评头论足",
			        ko: "차가운 차를 마시며 당사자 없는 뒷담화 재판",
			    },
			    d: 93.6
			},
            {
			    t: "muzaihoumen desu\n無(む)罪(ざい)放免(ほうめん)です",
			    tr: {
			        en: "I'm let off scot-free",
			        ch: "我就这样无罪释放了",
			        ko: "이걸로 무죄 방면입니다",
			    },
			    d: 97.4
			},
            {
			    t: "shikoshiku sugina yatsu ha urame ni deru\nしつこくしすぎな奴(やつ)は裏(うら)目(め)に出(で)る",
			    tr: {
			        en: "Push too hard, and it'll backfire",
			        ch: "太过纠缠，反而会适得其反",
			        ko: "너무 끈질기게 굴면 오히려 역효과가 나",
			    },
			    d: 99.1
			},
            {
			    t: "heya ni kazaru shikuramen\n部屋(へや)に飾(かざ)るシクラメン",
			    tr: {
			        en: "A cyclamen adorning my room",
			        ch: "装点房间的仙客来",
			        ko: "방을 장식하는 시클라멘",
			    },
			    d: 102.4
			},
            {
			    t: "tameiki de hanabira ga yureru\nため息(いき)で花(はな)びらが揺(ゆ)れる",
			    tr: {
			        en: "The petals sway with every sigh",
			        ch: "花瓣随着叹息轻轻摇曳",
			        ko: "한숨에 꽃잎이 흔들려",
			    },
			    d: 104.4
			},
            {
			    t: "aa mou renraku mo shinai\nああもう連絡(れんらく)もしない",
			    tr: {
			        en: "Ah, I won't even contact you anymore",
			        ch: "啊，我再也不联系你了",
			        ko: "아, 이제 연락도 안 할래",
			    },
			    d: 107.8
			},
            {
			    t: "okorareru koto niwa\n怒(おこ)られることには",
			    tr: {
			        en: "When it comes to being scolded",
			        ch: "至于被人责备这件事",
			        ko: "혼나는 일에는",
			    },
			    d: 109.7
			},
            {
			    t: "sou naisei nai kara\nそう耐性(ないせい)ないから",
			    tr: {
			        en: "Well, I just can't handle it",
			        ch: "因为我实在经不起这种事",
			        ko: "난 그런 거 버틸 내성이 없거든",
			    },
			    d: 111.4
			},
            {
			    t: "kirai ni natta tsumori dewa nainoyo\n嫌(きら)いになったつもりではないのよ",
			    tr: {
			        en: "It's not that I've come to hate you",
			        ch: "我并不是已经讨厌你了",
			        ko: "널 싫어하게 된 건 아니야",
			    },
			    d: 112.6
			},
            {
			    t: "「mengo」「mengo」「men...」\n「メンゴ」「メンゴ」「メン...」",
			    tr: {
			        en: "\"Sowwy,\" \"sowwy,\" \"so...\"",
			        ch: "「抱歉」「抱歉」「抱……」",
			        ko: "「미안」「미안」「미…」",
			    },
			    d: 115.4
			},
            {
			    t: "dekakenaide ALL DAY IN MY ROOM\n出(で)かけないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't go out, all day in my room",
			        ch: "别出门，整天待在我的房间里",
			        ko: "나가지 마, 하루 종일 내 방에서",
			    },
			    d: 117.3
			},
            {
			    t: "narasanaide ALL DAY IN MY ROOM\n鳴(な)らさないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't let it ring, all day in my room",
			        ch: "别让它响，整天待在我的房间里",
			        ko: "울리지 마, 하루 종일 내 방에서",
			    },
			    d: 120.1
			},
            {
			    t: "shaberanaide ALL DAY IN MY ROOM\n喋(しゃべ)らないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't talk, all day in my room",
			        ch: "别说话，整天待在我的房间里",
			        ko: "말하지 마, 하루 종일 내 방에서",
			    },
			    d: 122.4
			},
            {
			    t: "hitori kiri de isasete yone\n一人(ひとり)きりで居(い)させてよね",
			    tr: {
			        en: "Just let me be alone, okay?",
			        ch: "就让我一个人待着嘛，好不好？",
			        ko: "그냥 나 혼자 있게 해 줘, 응?",
			    },
			    d: 125.4
			},
            {
			    t: "modoranaide ALL DAY IN MY ROOM\n戻(もど)らないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't come back, all day in my room",
			        ch: "别回来，整天待在我的房间里",
			        ko: "돌아오지 마, 하루 종일 내 방에서",
			    },
			    d: 128.2
			},
            {
			    t: "sagasanaide ALL DAY IN MY ROOM\n探(さが)さないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't look for me, all day in my room",
			        ch: "别找我，整天待在我的房间里",
			        ko: "날 찾지 마, 하루 종일 내 방에서",
			    },
			    d: 130.6
			},
            {
			    t: "sawaranaide ALL DAY IN MY ROOM\n触(さわ)らないで ALL DAY IN MY ROOM",
			    tr: {
			        en: "Don't touch me, all day in my room",
			        ch: "别碰我，整天待在我的房间里",
			        ko: "날 건드리지 마, 하루 종일 내 방에서",
			    },
			    d: 133.2
			},
            {
			    t: "hitori kiri de isasete yone\n一人(ひとり)きりで居(い)させてよね",
			    tr: {
			        en: "Just let me be alone, okay?",
			        ch: "就让我一个人待着嘛，好不好？",
			        ko: "그냥 나 혼자 있게 해 줘, 응?",
			    },
			    d: 135.9
			},
            {
                t: "All day, oh my, all day, oh my in my room",
                translationMode: "en",
                tr: {
                    ja: "一日中、ああ、ずっと、ああ、僕の部屋で",
                    ch: "一整天，哦天哪，一整天，在我的房间里",
                    ko: "하루 종일, 오 이런, 하루 종일, 내 방에서"
                },
                d: 139.4
            },
            {
                t: "All day, oh my, all day, oh my in my room",
                translationMode: "en",
                tr: {
                    ja: "一日中、ああ、ずっと、ああ、僕の部屋で",
                    ch: "一整天，哦天哪，一整天，在我的房间里",
                    ko: "하루 종일, 오 이런, 하루 종일, 내 방에서"
                },
                d: 144.4
            },
            {
                t: "All day, oh my, all day, oh my in my room",
                translationMode: "en",
                tr: {
                    ja: "一日中、ああ、ずっと、ああ、僕の部屋で",
                    ch: "一整天，哦天哪，一整天，在我的房间里",
                    ko: "하루 종일, 오 이런, 하루 종일, 내 방에서"
                },
                d: 149.9
            },
            {
                t: "All day, oh my, all day, oh my in my room",
                translationMode: "en",
                tr: {
                    ja: "一日中、ああ、ずっと、ああ、僕の部屋で",
                    ch: "一整天，哦天哪，一整天，在我的房间里",
                    ko: "하루 종일, 오 이런, 하루 종일, 내 방에서"
                },
                d: 155.4
            }
		]
	},
    lyric_good_dream: {
		message: "♪ MUSIC [ Kirara Magic : Good Dream(feat. Shion) ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
            {
                t: "urei na hibi ni sabite\n憂(うれ)いな日々(ひび)に錆(さ)びて",
                tr: {
                    en: "Rusting away in these sorrowful days",
                    ch: "在忧郁的日子里渐渐锈蚀",
                    ko: "근심스러운 나날 속에 녹슬어 가고",
                },
                d: 2.3
            },
            {
                t: "watashi no namae mo wasurete iku\n私(わたし)の名(な)前(まえ)も忘(わす)れていく",
                tr: {
                    en: "Even my own name is slowly fading from memory",
                    ch: "就连自己的名字也渐渐遗忘",
                    ko: "내 이름마저 서서히 잊혀 가고",
                },
                d: 7.5
            },
            {
                t: "kirei na uso goto\n綺(き)麗(れい)な嘘(うそ)ごと",
                tr: {
                    en: "Along with all those beautiful lies",
                    ch: "连同那些美丽的谎言",
                    ko: "그 아름다운 거짓말까지 전부",
                },
                d: 13.4
            },
            {
                t: "jibun wo damashi tsuzukete\n自(じ)分(ぶん)を騙(だま)し続(つづ)けて",
                tr: {
                    en: "I keep on deceiving myself",
                    ch: "不断地欺骗着自己",
                    ko: "계속해서 나 자신을 속이며",
                },
                d: 15.9
            },
            {
                t: "ima yume de aeru\n今(いま)夢(ゆめ)で会(あ)える",
                tr: {
                    en: "Now I can see you in my dreams",
                    ch: "如今还能在梦中与你相见",
                    ko: "이제 꿈속에서 너를 만날 수 있어",
                },
                d: 20.3
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: "",
                },
                d: 29.0
            },
            {
                t: "kiri ga harenai\n霧(きり)が晴(は)れない",
                tr: {
                    en: "The fog just won't lift",
                    ch: "迷雾始终无法散去",
                    ko: "안개는 좀처럼 걷히지 않아",
                },
                d: 49.0
            },
            {
                t: "ashiato wo kakusu you ni\n足跡(あしあと)を隠(かく)すように",
                tr: {
                    en: "As if trying to hide my footsteps",
                    ch: "仿佛要将自己的足迹藏起",
                    ko: "발자국을 감추려는 듯이",
                },
                d: 51.7
            },
            {
                t: "mori ni mayotta furi shite\n森(もり)に迷(まよ)った振(ふ)りして",
                tr: {
                    en: "Pretending I've lost my way in the forest",
                    ch: "假装自己迷失在森林之中",
                    ko: "숲속에서 길을 잃은 척하며",
                },
                d: 54.7
            },
            {
                t: "tada mae ni susumenai\nただ前(まえ)に進(すす)めない",
                tr: {
                    en: "I just can't move forward",
                    ch: "只是无法继续向前迈进",
                    ko: "그저 앞으로 나아갈 수 없어",
                },
                d: 60.6
            },
            {
                t: "ashita wa konakute ii\n明日(あした)は来(こ)なくていい",
                tr: {
                    en: "I don't need tomorrow to come",
                    ch: "明天不必到来也无妨",
                    ko: "내일은 오지 않아도 괜찮아",
                },
                d: 63.2
            },
            {
                t: "fukai nemuri ni ochite iku\n深(ふか)い眠(ねむ)りに落(お)ちていく",
                tr: {
                    en: "I'm sinking into a deep sleep",
                    ch: "渐渐坠入深沉的睡眠",
                    ko: "깊은 잠 속으로 빠져들어 가",
                },
                d: 66.0
            },
            {
                t: "oyasumi kyou wa owarasete\nお休(やす)み 今日(きょう)は終(お)わらせて",
                tr: {
                    en: "Goodnight, let today finally come to an end",
                    ch: "晚安，就让今天到此结束吧",
                    ko: "잘 자, 오늘은 이대로 끝내 줘",
                },
                d: 71.1
            },
            {
                t: "oyasumi nagai yoru ni\nお休(やす)み 長(なが)い夜(よる)に",
                tr: {
                    en: "Goodnight, into this endless night",
                    ch: "晚安，愿沉入这漫长的夜晚",
                    ko: "잘 자, 이 길고 긴 밤에",
                },
                d: 76.7
            },
            {
                t: "hajimete jibun wo yurushite ii\n初(はじ)めて自(じ)分(ぶん)を許(ゆる)していい",
                tr: {
                    en: "For the first time, it's okay to forgive myself",
                    ch: "第一次，我终于可以原谅自己",
                    ko: "처음으로 나 자신을 용서해도 괜찮아",
                },
                d: 82.4
            },
            {
                t: "natsukashii noni\n懐(なつ)かしいのに",
                tr: {
                    en: "Even though it feels so familiar",
                    ch: "明明如此令人怀念",
                    ko: "이렇게나 그리운데도",
                },
                d: 88.9
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: "",
                },
                d: 93.4
            },
            {
                t: "mata hanashi wo kaketemo ii\nまた話(はなし)をかけてもいい",
                tr: {
                    en: "Would it be okay if I spoke to you again?",
                    ch: "我还能再次向你搭话吗？",
                    ko: "다시 말을 걸어도 괜찮을까?",
                },
                d: 119.8
            },
            {
                t: "warui yume kara tsuredashite\n悪(わる)い夢(ゆめ)から連(つ)れ出(だ)して",
                tr: {
                    en: "Take me away from this nightmare",
                    ch: "带我逃离这场噩梦",
                    ko: "이 나쁜 꿈에서 나를 데리고 나가 줘",
                },
                d: 124.3
            },
            {
                t: "hane pen de issyo ni e egakou\n羽(はね)ペンで一緒(いっしょ)に絵(え)描(えが)こう",
                tr: {
                    en: "Let's draw together with a feather pen",
                    ch: "让我们一起用羽毛笔描绘画卷",
                    ko: "깃펜으로 함께 그림을 그리자",
                },
                d: 131.1
            },
            {
                t: "futari botti de yozora wo\nふたりぼっちで夜(よ)空(ぞら)を",
                tr: {
                    en: "Just the two of us, beneath the night sky",
                    ch: "只有我们两人，一同仰望夜空",
                    ko: "우리 둘만이 함께 밤하늘을",
                },
                d: 135.4
            },
            {
                t: "oyasumi kyou wa owarasete\nお休(やす)み 今日(きょう)は終(お)わらせて",
                tr: {
                    en: "Goodnight, let today finally come to an end",
                    ch: "晚安，就让今天到此结束吧",
                    ko: "잘 자, 오늘은 이대로 끝내 줘",
                },
                d: 141.6
            },
            {
                t: "oyasumi nagai yoru ni\nお休(やす)み 長(なが)い夜(よる)に",
                tr: {
                    en: "Goodnight, into this endless night",
                    ch: "晚安，愿沉入这漫长的夜晚",
                    ko: "잘 자, 이 길고 긴 밤에",
                },
                d: 147.3
            },
            {
                t: "yoake made mahou yo tokenaide\n夜明(よあ)けまで魔(ま)法(ほう)よ解(と)けないで",
                tr: {
                    en: "Oh, magic, please don't fade until dawn",
                    ch: "啊，魔法啊，请一直持续到黎明",
                    ko: "마법이여, 부디 새벽까지 풀리지 말아 줘",
                },
                d: 152.7
            },
            {
                t: "nemuru mori no ohime\n眠(ねむ)る森(もり)のお姫(ひめ)",
                tr: {
                    en: "The princess of the sleeping forest",
                    ch: "沉睡森林中的公主",
                    ko: "잠든 숲속의 공주",
                },
                d: 159.7
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: "",
                },
                d: 164.8
            },
            {
                t: "namida ga sotto\n涙(なみだ)がそっと",
                tr: {
                    en: "And the tears gently...",
                    ch: "泪水悄然地……",
                    ko: "눈물이 살며시...",
                },
                d: 191.0
            },
            {
                t: "amaoto ni awasete ku\n雨音(あまおと)に合(あ)わせてく",
                tr: {
                    en: "Keeping in time with the sound of the rain",
                    ch: "随着雨声的节奏",
                    ko: "빗소리에 맞춰 가",
                },
                d: 196.8
            },
            {
                t: "kanashimi wo mizu ni tokete\n悲(かな)しみを水(みず)に溶(と)けて",
                tr: {
                    en: "Let the sorrow dissolve into water",
                    ch: "让悲伤融化在水中",
                    ko: "슬픔을 물속에 녹여 내고",
                },
                d: 202.2
            },
            {
                t: "atatakai yume ni kawaru\n暖(あたた)かい夢(ゆめ)に変(か)わる",
                tr: {
                    en: "It turns into a warm and gentle dream",
                    ch: "化作温暖而柔和的梦",
                    ko: "따스하고 포근한 꿈으로 바뀌어",
                },
                d: 206.2
            },
            {
                t: "kiesou na toki ni\n消(き)えそうな時(とき)に",
                tr: {
                    en: "Just when I'm about to disappear",
                    ch: "就在我即将消失之时",
                    ko: "내가 사라질 것만 같은 순간에",
                },
                d: 212.3
            },
            {
                t: "watashi wo takishimete\n私(わたし)を抱(だ)きしめて",
                tr: {
                    en: "Hold me close in your arms",
                    ch: "请紧紧拥抱我",
                    ko: "나를 꼭 끌어안아 줘",
                },
                d: 217.4
            },
            {
                t: "yuruyaka ni sekai wa mawaru\n緩(ゆる)やかに世(せ)界(かい)は回(まわ)る",
                tr: {
                    en: "The world keeps turning slowly",
                    ch: "世界缓缓地转动着",
                    ko: "세상은 느릿하게 돌아가고",
                },
                d: 223.2
            },
            {
                t: "ashita mo kitto aeru\n明日(あした)もきっと会(あ)える",
                tr: {
                    en: "I'm sure we'll meet again tomorrow",
                    ch: "明天我们一定还能再见",
                    ko: "내일도 분명 다시 만날 수 있어",
                },
                d: 228.8
            }
		]
	},
    lyric_sunny_rain: {
		message: "♪ MUSIC [ Kirara Magic : Sunny Rain(feat. Shion) ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "mada kimi wo omoi nagara\nまだ君(きみ)想(おも)いながら",
                tr: {
                    en: "While I still think of you",
                    ch: "依然思念着你",
                    ko: "아직도 너를 생각하면서"
                },
                d: 25.3
            },
            {
                t: "jibun ni mukiaitakunai\n自(じ)分(ぶん)に向(む)き合(あ)いたくない",
                tr: {
                    en: "I don't want to face myself",
                    ch: "我不想面对自己",
                    ko: "나 자신과 마주하고 싶지 않아"
                },
                d: 29.3
            },
            {
                t: "omoi wo omoi to\n思(おも)いを重(おも)いと",
                tr: {
                    en: "My feelings are seen as a burden",
                    ch: "将这份心意视为沉重的负担",
                    ko: "내 마음을 무겁다고 여기며"
                },
                d: 33.8
            },
            {
                t: "kimi ni omowaretakunai demo\n君(きみ)に思(おも)われたくないでも",
                tr: {
                    en: "I don't want you to think of me, but...",
                    ch: "我不想让你想着我，但是……",
                    ko: "네가 나를 생각하지 않았으면 하지만..."
                },
                d: 36.5
            },
            {
                t: "mada kimi wo sagasou to\nまだ君(きみ)を探(さが)そうと",
                tr: {
                    en: "Still trying to search for you",
                    ch: "依然试图寻找你",
                    ko: "아직도 너를 찾으려 하고"
                },
                d: 42.3
            },
            {
                t: "mizuiro no sekai ni ochiru\n水色(みずいろ)の世(せ)界(かい)に落(お)ちる",
                tr: {
                    en: "Falling into a pale blue world",
                    ch: "坠入一片浅蓝色的世界",
                    ko: "하늘빛 세상 속으로 떨어져"
                },
                d: 47.0
            },
            {
                t: "kono mama damaru to omou to\nこのまま黙(だま)ると思(おも)うと",
                tr: {
                    en: "When I think about staying silent like this",
                    ch: "一想到就这样继续沉默下去",
                    ko: "이대로 침묵할 거라고 생각하면"
                },
                d: 53.5
            },
            {
                t: "kokoro ga kumoru mitai ni\n心(こころ)が曇(くも)るみたいに",
                tr: {
                    en: "As if my heart were clouding over",
                    ch: "仿佛内心也蒙上了一层阴霾",
                    ko: "마음이 흐려지는 것처럼"
                },
                d: 60.1
            },
            {
                t: "sono toki ni\nその時(とき)に",
                tr: {
                    en: "At that moment",
                    ch: "就在那时",
                    ko: "그 순간에"
                },
                d: 66.8
            },
            {
                t: "guuzen to futte kita\n偶然(ぐうぜん)と降(ふ)ってきた",
                tr: {
                    en: "It came falling down by chance",
                    ch: "如同偶然般降临而来",
                    ko: "우연처럼 내려왔어"
                },
                d: 69.8
            },
            {
                t: "kitsuneame to yuu\n狐(きつね)雨(あめ)と言(ゆ)う",
                tr: {
                    en: "They call it a sunshower",
                    ch: "这被称为狐雨",
                    ko: "여우비라고 불러"
                },
                d: 73.1
            },
            {
                t: "hareteta sora nanoni\n晴(は)れてた空(そら)なのに",
                tr: {
                    en: "Even though the sky was clear",
                    ch: "明明天空还是晴朗的",
                    ko: "분명 맑게 갠 하늘이었는데"
                },
                d: 77.8
            },
            {
                t: "wagamama de furasetai\nわがままで降(ふ)らせたい",
                tr: {
                    en: "I want to make it rain on a whim",
                    ch: "任性地想让雨落下来",
                    ko: "내 멋대로 비를 내리게 하고 싶어"
                },
                d: 81.2
            },
            {
                t: "konna guuzen unmei to yobou\nこんな偶然(ぐうぜん) 運命(うんめい)と呼(よ)ぼう",
                tr: {
                    en: "Let's call such a coincidence fate",
                    ch: "就把这样的偶然称作命运吧",
                    ko: "이런 우연을 운명이라고 부르자"
                },
                d: 85.4
            },
            {
                t: "Didida dida yume no naka\nDidida dida 夢(ゆめ)の中(なか)",
                tr: {
                    en: "Didida dida, inside a dream",
                    ch: "Didida dida，在梦境之中",
                    ko: "Didida dida, 꿈속에서"
                },
                d: 92.1
            },
            {
                t: "kimi ga okosu made\n君(きみ)が起(お)こすまで",
                tr: {
                    en: "Until you wake me up",
                    ch: "直到你将我唤醒",
                    ko: "네가 나를 깨울 때까지"
                },
                d: 95.4
            },
            {
                t: "Dancin for u，dancin for felicity",
                translationMode: "en",
                tr: {
                    ja: "君のために踊り、幸せのために踊る",
                    ch: "为你起舞，为幸福起舞",
                    ko: "너를 위해 춤추고, 행복을 위해 춤춰"
                },
                d: 98.6
            },
            {
                t: "",
                tr: {
                    ja: "",
                    ch: "",
                    ko: ""
                },
                d: 105.5
            },
            {
                t: "mitoreteta sora nanoni\n見惚(みと)れてた空(そら)なのに",
                tr: {
                    en: "Even though I was mesmerized by the sky",
                    ch: "明明曾为那片天空深深着迷",
                    ko: "그토록 넋을 잃고 바라보던 하늘이었는데"
                },
                d: 157.4
            },
            {
                t: "kono mama de hanasetai\nこのままで離(はな)せたい",
                tr: {
                    en: "I want to let go just as things are",
                    ch: "我想就这样放手",
                    ko: "이대로 놓아주고 싶어"
                },
                d: 160.7
            },
            {
                t: "kasa nanka iranai kara\n傘(かさ)なんか要(い)らないから",
                tr: {
                    en: "Because I don't need an umbrella",
                    ch: "因为我才不需要什么雨伞",
                    ko: "우산 따위 필요 없으니까"
                },
                d: 164.9
            },
            {
                t: "Didida dida yume no naka\nDidida dida 夢(ゆめ)の中(なか)",
                tr: {
                    en: "Didida dida, inside a dream",
                    ch: "Didida dida，在梦境之中",
                    ko: "Didida dida, 꿈속에서"
                },
                d: 171.4
            },
            {
                t: "okoshite kuru made\n起(お)こしてくるまで",
                tr: {
                    en: "Until you come and wake me up",
                    ch: "直到你过来唤醒我",
                    ko: "네가 와서 나를 깨울 때까지"
                },
                d: 174.7
            },
            {
                t: "Dancin for u，dancin for felicity",
                translationMode: "en",
                tr: {
                    ja: "君のために踊り、幸せのために踊る",
                    ch: "为你起舞，为幸福起舞",
                    ko: "너를 위해 춤추고, 행복을 위해 춤춰"
                },
                d: 178.3
            }
		]
	},
    lyric_aurora_vip: {
		message: "♪ MUSIC [ Kirara Magic : Aurora VIP(feat. Shion) ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "shizukana sekai de\n静(しず)かな世(せ)界(かい)で",
                tr: {
                    en: "In a quiet world",
                    ch: "在寂静的世界里",
                    ko: "고요한 세상에서"
                },
                d: 14.4
            },
            {
                t: "watashi dake\n私(わたし)だけ",
                tr: {
                    en: "Just me",
                    ch: "只有我一人",
                    ko: "나 혼자만"
                },
                d: 18.7
            },
            {
                t: "kioku no hazama ni kimi wo sagasu\n記(き)憶(おく)の狭(は)間(ざま)に君(きみ)を探(さが)す",
                tr: {
                    en: "I search for you in the gaps between my memories",
                    ch: "在记忆的缝隙中寻找你",
                    ko: "기억의 틈새에서 너를 찾아"
                },
                d: 21.0
            },
            {
                t: "nee kikoeru kana\nねえ 聞(き)こえるかな",
                tr: {
                    en: "Hey, I wonder if you can hear me",
                    ch: "呐，你能听见吗？",
                    ko: "있잖아, 내 목소리가 들릴까?"
                },
                d: 27.9
            },
            {
                t: "kuucyuu yureteru hikari ga\n空(くう)中(ちゅう)揺(ゆ)れてる光(ひかり)が",
                tr: {
                    en: "The light swaying in the air",
                    ch: "在空中摇曳的光芒",
                    ko: "허공에서 흔들리는 빛이"
                },
                d: 32.4
            },
            {
                t: "aruiteru tsumetai kaze no naka\n歩(ある)いている冷(つめ)たい風(かぜ)の中(なか)",
                tr: {
                    en: "Walking through the cold wind",
                    ch: "行走在寒冷的风中",
                    ko: "차가운 바람 속을 걸으며"
                },
                d: 39.0
            },
            {
                t: "yuki no kessyou ga sora e maiochiru\n雪(ゆき)の結(けっ)晶(しょう)が空(そら)へ舞(ま)い落(お)ちる",
                tr: {
                    en: "Snowflakes flutter down from the sky",
                    ch: "雪花飞舞着飘落天空",
                    ko: "눈송이가 하늘에서 춤추듯 내려와"
                },
                d: 45.2
            },
            {
                t: "hoshi no hikari wo atsumete\n星(ほし)の光(ひかり)を集(あつ)めて",
                tr: {
                    en: "Gathering the light of the stars",
                    ch: "收集星星的光芒",
                    ko: "별빛을 모아서"
                },
                d: 52.1
            },
            {
                t: "omoikasaneta aru yume wa\n思(おも)い重(かさ)ねたある夢(ゆめ)は",
                tr: {
                    en: "The dream woven from our thoughts",
                    ch: "那承载着重重思绪的梦",
                    ko: "마음을 거듭 쌓아 올린 어떤 꿈은"
                },
                d: 58.4
            },
            {
                t: "ourora\nオーロラ",
                tr: {
                    en: "Aurora",
                    ch: "极光",
                    ko: "오로라"
                },
                d: 63.8
            },
            {
                t: "",
                tr: {
                    ja: "",
                    ch: "",
                    ko: ""
                },
                d: 67.7
            },
            {
                t: "umi no kanata mo\n海(うみ)の彼方(かなた)も",
                tr: {
                    en: "Even beyond the sea",
                    ch: "就连大海的彼岸",
                    ko: "바다 저편에도"
                },
                d: 92.5
            },
            {
                t: "sora no mukou mo\n空(そら)の向(む)こうも",
                tr: {
                    en: "Even beyond the sky",
                    ch: "就连天空的另一边",
                    ko: "하늘 너머에도"
                },
                d: 96.2
            },
            {
                t: "sekai no hate nimo\n世(せ)界(かい)の果(は)てにも",
                tr: {
                    en: "Even at the ends of the world",
                    ch: "就连世界的尽头",
                    ko: "세상 끝에도"
                },
                d: 99.0
            },
            {
                t: "kimi wa inai\n君(きみ)はいない",
                tr: {
                    en: "You are nowhere to be found",
                    ch: "却没有你的身影",
                    ko: "너는 어디에도 없어"
                },
                d: 102.9
            },
            {
                t: "nee yume wa owaru\nねえ 夢(ゆめ)は終(お)わる",
                tr: {
                    en: "Hey, the dream is coming to an end",
                    ch: "呐，梦就要结束了",
                    ko: "있잖아, 꿈은 끝나 가"
                },
                d: 105.9
            },
            {
                t: "afureteita hoshi no namida\n溢(あふ)れていた星(ほし)の涙(なみだ)",
                tr: {
                    en: "The tears of stars that were overflowing",
                    ch: "曾经满溢而出的星之泪",
                    ko: "넘쳐흐르고 있던 별의 눈물"
                },
                d: 110.3
            },
            {
                t: "shizunde iru fukai yami no naka\n沈(しず)んでいる深(ふか)い闇(やみ)の中(なか)",
                tr: {
                    en: "Deep within the darkness where I am sinking",
                    ch: "在不断沉沦的深邃黑暗之中",
                    ko: "가라앉고 있는 깊은 어둠 속에서"
                },
                d: 116.8
            },
            {
                t: "tooku no koe ga watashi wo yonde ita\n遠(とお)くの声(こえ)が私(わたし)を呼(よ)んでいた",
                tr: {
                    en: "A distant voice was calling out to me",
                    ch: "远方的声音曾呼唤着我",
                    ko: "먼 곳의 목소리가 나를 부르고 있었어"
                },
                d: 123.2
            },
            {
                t: "sono koe wo tadoreru nara\nその声(こえ)を辿(たど)れるなら",
                tr: {
                    en: "If only I could follow that voice",
                    ch: "如果能够循着那声音前行",
                    ko: "그 목소리를 따라갈 수 있다면"
                },
                d: 129.7
            },
            {
                t: "fuyu no kiseki ni inoru\n冬(ふゆ)の奇(き)跡(せき)に祈(いの)る",
                tr: {
                    en: "I pray for a winter miracle",
                    ch: "向冬日的奇迹祈愿",
                    ko: "겨울의 기적에 기도해"
                },
                d: 136.3
            },
            {
                t: "You and me",
                translationMode: "en",
                tr: {
                    ja: "君と私",
                    ch: "你和我",
                    ko: "너와 나"
                },
                d: 141.9
            },
            {
                t: "",
                tr: {
                    ja: "",
                    ch: "",
                    ko: ""
                },
                d: 145.8
            },
            {
                t: "negai ga kanau nara\n願(ねが)いが叶(かな)うなら",
                tr: {
                    en: "If my wish could come true",
                    ch: "如果愿望能够实现",
                    ko: "소원이 이루어진다면"
                },
                d: 170.4
            },
            {
                t: "mou ichido takishimete hoshii\nもう一(いち)度(ど)抱(だ)きしめて欲(ほ)しい",
                tr: {
                    en: "I want you to hold me once more",
                    ch: "希望你能再次拥抱我",
                    ko: "한 번 더 나를 꼭 안아 줬으면 해"
                },
                d: 176.8
            },
            {
                t: "I miss you",
                translationMode: "en",
                tr: {
                    ja: "君が恋しい",
                    ch: "我想念你",
                    ko: "네가 그리워"
                },
                d: 181.4
            },
            {
                t: "tomaranai no\n止(と)まらないの",
                tr: {
                    en: "It just won't stop",
                    ch: "无法停止",
                    ko: "멈추지 않아"
                },
                d: 184.6
            },
            {
                t: "toki no nagare\n時(とき)の流(なが)れ",
                tr: {
                    en: "The passage of time",
                    ch: "时光的流逝",
                    ko: "시간의 흐름"
                },
                d: 187.6
            },
            {
                t: "subete wasuresou\n全(すべ)て忘(わす)れそう",
                tr: {
                    en: "I feel like I'll forget everything",
                    ch: "仿佛就要忘记一切",
                    ko: "모든 것을 잊어버릴 것 같아"
                },
                d: 190.7
            },
            {
                t: "I need you",
                translationMode: "en",
                tr: {
                    ja: "君が必要なんだ",
                    ch: "我需要你",
                    ko: "네가 필요해"
                },
                d: 194.6
            },
            {
                t: "nagaku nareru kyori\n長(なが)くなれる距(きょ)離(り)",
                tr: {
                    en: "A distance that keeps growing longer",
                    ch: "不断拉长的距离",
                    ko: "점점 더 멀어지는 거리"
                },
                d: 197.4
            },
            {
                t: "me wo tojireba mada modoreru nokana\n目(め)を閉(と)じればまだ戻(もど)れるのかな",
                tr: {
                    en: "I wonder if I can still go back when I close my eyes",
                    ch: "如果闭上双眼，是否还能回到过去呢",
                    ko: "눈을 감으면 아직 돌아갈 수 있을까"
                },
                d: 201.1
            }
		]
	},
    lyric_z: {
		message: "♪ MUSIC [ 澤野弘之 : &Z(feat. 瑞葵) ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
            {   
                t: "kimi no te ga hirogeta nani mo nai sora yo\n君(きみ)の手(て)が広(ひろ)げた何(なに)もない空(そら)よ",
                tr: {
                    en: "The empty sky your hands have opened",
                    ch: "你双手展开的空旷天空",
                    ko: "네 두 손이 펼쳐 놓은 텅 빈 하늘"
                },
                d: 16.1
            },
            {
                t: "rikutsu no umi dake no kai wo asobeba\n理屈(りくつ)の海(うみ)だけの解(かい)を遊(あそ)べば",
                tr: {
                    en: "If you play with answers found only in a sea of logic",
                    ch: "若只在理性的海洋中玩味答案",
                    ko: "이성의 바다에서 답만을 가지고 논다면"
                },
                d: 22.0
            },
            {
                t: "hodoite wa afureta tagai no namida\nほどいては溢(あふ)れた互(たが)いのナミダ",
                tr: {
                    en: "The tears we shared, unraveling and overflowing",
                    ch: "彼此的泪水，解开后满溢而出",
                    ko: "풀어내자 서로의 눈물이 넘쳐흘렀어"
                },
                d: 28.2
            },
            {
                t: "kouka shita kotoba・uso・kimagure\n降(こう)下(か)した言(こと)葉(ば)・嘘(うそ)・キマグレ",
                tr: {
                    en: "Falling words, lies, and whims",
                    ch: "坠落的话语、谎言与任性",
                    ko: "떨어져 내린 말과 거짓말, 변덕"
                },
                d: 33.1
            },
            {
                t: "soul・art rizumu wo kanadete\nsoul・artリズムを奏(かな)でて",
                tr: {
                    en: "Play the soul・art rhythm",
                    ch: "奏响 soul・art 的节奏",
                    ko: "soul・art 리듬을 연주해"
                },
                d: 38.2
            },
            {
                t: "aizu wo ringu ni tsunagu\n合(あい)図(ず)をリングに繋(つな)ぐ",
                tr: {
                    en: "Connect the signal to the ring",
                    ch: "将信号连接到环中",
                    ko: "신호를 링에 연결해"
                },
                d: 44.5
            },
            {
                t: "katachi dake no shisutemu to\n形(かたち)だけのシステムと",
                tr: {
                    en: "And a system that's all just appearances",
                    ch: "以及徒有其表的系统",
                    ko: "겉모습뿐인 시스템과"
                },
                d: 51.4
            },
            {
                t: "katami dake no majinai mo\n形(かた)見(み)だけの呪(まじな)いも",
                tr: {
                    en: "Even the keepsakes and little charms",
                    ch: "连遗物般的护身符也一样",
                    ko: "유품처럼 남은 부적마저도"
                },
                d: 54.3
            },
            {
                t: "toubounin no hajirai oto\n逃亡人(とうぼうにん)の恥(は)じらい音(おと)",
                tr: {
                    en: "The sound of a fugitive's shame",
                    ch: "逃亡者羞怯的声音",
                    ko: "도망자의 부끄러운 소리"
                },
                d: 57.2
            },
            {
                t: "souzou Drive CarryOn iji na TIRE\n想像(そうぞう)Drive CarryOn 意地(いじ)なTIRE",
                tr: {
                    en: "Imagined Drive CarryOn, stubborn TIRE",
                    ch: "想象中的 Drive CarryOn，固执的 TIRE",
                    ko: "상상의 Drive CarryOn, 고집스러운 TIRE"
                },
                d: 62.4
            },
            {
                t: "gokai aru doa ni zero ga nemuri kaketa\n誤(ご)解(かい)あるドアにゼロが眠(ねむ)りかけた",
                tr: {
                    en: "Zero was about to fall asleep at a door of misunderstandings",
                    ch: "零在充满误解的门前即将入睡",
                    ko: "오해로 가득한 문 앞에서 제로가 잠들려 했어"
                },
                d: 67.6
            },
            {
                t: "tokei daita hito to tenshi\n時(と)計(けい)抱(だ)いた人(ひと)と天(てん)使(し)",
                tr: {
                    en: "A person holding a clock, and an angel",
                    ch: "怀抱时钟的人与天使",
                    ko: "시계를 품은 사람과 천사"
                },
                d: 74.1
            },
            {
                t: "towa ni aku dooru tachi\n永久(とわ)に飽(あ)くドール達(たち)",
                tr: {
                    en: "Dolls that grow eternally weary",
                    ch: "永远厌倦的玩偶们",
                    ko: "영원히 싫증 내는 인형들"
                },
                d: 77.3
            },
            {
                t: "mata onaji kaze ni mogaite\nまた同(おな)じ風邪(かぜ)にモガいて",
                tr: {
                    en: "Struggling once again with the same old sickness",
                    ch: "再次在同样的病痛中挣扎",
                    ko: "또다시 같은 아픔 속에서 몸부림치며"
                },
                d: 81.3
            },
            {
                t: "come on tell me why we are here?",
                translationMode: "en",
                tr: {
                    ja: "さあ、なぜ僕たちはここにいるのか教えてくれないか？",
                    ch: "来吧，告诉我我们为何在这里？",
                    ko: "자, 우리가 여기 있는 이유를 말해 줘"
                },
                d: 90.3
            },
            {
                t: "This endless bloody war",
                translationMode: "en",
                tr: {
                    ja: "この終わりのない血塗られた戦争",
                    ch: "这场无尽的血腥战争",
                    ko: "이 끝없는 피비린내 나는 전쟁"
                },
                d: 93.5
            },
            {
                t: "Why I'm crying in the sky",
                translationMode: "en",
                tr: {
                    ja: "なぜ僕は空で泣いているんだろう",
                    ch: "我为何在天空中哭泣？",
                    ko: "나는 왜 하늘에서 울고 있을까?"
                },
                d: 96.3
            },
            {
                t: "You guys are not little boys?",
                translationMode: "en",
                tr: {
                    ja: "君たちはもう子供じゃないだろう？",
                    ch: "你们已经不是小孩子了吧？",
                    ko: "너희는 이제 어린애가 아니잖아?"
                },
                d: 98.1
            },
            {
                t: "Just stop what you're doing for me",
                translationMode: "en",
                tr: {
                    ja: "僕のために、今していることをやめてくれ",
                    ch: "为了我，先停下你正在做的事吧",
                    ko: "날 위해 네가 하던 일을 그만둬"
                },
                d: 102.4
            },
            {
                t: "It's not really good for you",
                translationMode: "en",
                tr: {
                    ja: "それは君にとってあまり良くないんだ",
                    ch: "那对你真的不好",
                    ko: "그건 너에게 정말 좋지 않아"
                },
                d: 105.5
            },
            {
                t: "We should know where we're going?",
                translationMode: "en",
                tr: {
                    ja: "自分たちがどこへ向かっているのか、知っておくべきだろう？",
                    ch: "我们难道不该知道自己要去哪里吗？",
                    ko: "우리가 어디로 가는지 알아야 하지 않을까?"
                },
                d: 107.6
            },
            {
                t: "Nobody knows",
                translationMode: "en",
                tr: {
                    ja: "誰にも分からない",
                    ch: "没有人知道",
                    ko: "아무도 몰라"
                },
                d: 110.3
            },
            {
                t: "Fly High, How we got lost in here",
                translationMode: "en",
                tr: {
                    ja: "高く飛べ、僕たちはどうしてここで迷ってしまったんだろう",
                    ch: "高高飞翔——我们怎么会迷失在这里？",
                    ko: "높이 날아, 우린 어쩌다 여기서 길을 잃었을까?"
                },
                d: 112.3
            },
            {
                t: "Bullets pour like rain",
                translationMode: "en",
                tr: {
                    ja: "銃弾が雨のように降り注ぐ",
                    ch: "子弹如雨般倾泻而下",
                    ko: "총알이 비처럼 쏟아져"
                },
                d: 119.0
            },
            {
                t: "Our chances like shooting stars",
                translationMode: "en",
                tr: {
                    ja: "僕たちのチャンスは流れ星のように儚い",
                    ch: "我们的机会如流星般转瞬即逝",
                    ko: "우리의 기회는 별똥별처럼 스쳐 가"
                },
                d: 125.6
            },
            {
                t: "You can hear something in your heart",
                translationMode: "en",
                tr: {
                    ja: "君の心の中に何かが聞こえるはずだ",
                    ch: "你能听见心中有什么声音",
                    ko: "네 마음속에서 무언가 들려와"
                },
                d: 128.9
            },
            {
                t: "Everything is linked around the world",
                translationMode: "en",
                tr: {
                    ja: "世界中のすべてはつながっている",
                    ch: "世界各处的一切都彼此相连",
                    ko: "세상의 모든 것이 서로 연결되어 있어"
                },
                d: 131.4
            },
            {
                t: "Break your door to get out the other side",
                translationMode: "en",
                tr: {
                    ja: "扉を打ち破り、その向こう側へ進め",
                    ch: "打破你的门，抵达另一边",
                    ko: "문을 부수고 반대편으로 나아가"
                },
                d: 136.8
            },
            {
                t: "Face reality",
                translationMode: "en",
                tr: {
                    ja: "現実と向き合え",
                    ch: "面对现实",
                    ko: "현실을 마주해"
                },
                d: 142.0
            },
            {
                t: "You can hear my heart say only one",
                translationMode: "en",
                tr: {
                    ja: "僕の心がただ一つの言葉を叫ぶのが聞こえるはずだ",
                    ch: "你能听见我的心只说着一句话",
                    ko: "내 마음이 오직 한 가지를 말하는 게 들릴 거야"
                },
                d: 143.6
            },
            {
                t: "It always feel so good",
                translationMode: "en",
                tr: {
                    ja: "いつだって最高に気持ちいい",
                    ch: "感觉总是那么美好",
                    ko: "언제나 기분이 정말 좋아"
                },
                d: 148.7
            },
            {
                t: "It's so good for me",
                translationMode: "en",
                tr: {
                    ja: "僕にとっては本当に素晴らしいことだ",
                    ch: "这对我来说真好",
                    ko: "나에게는 정말 좋아"
                },
                d: 151.9
            },
            {
                t: "Every hope around the world",
                translationMode: "en",
                tr: {
                    ja: "世界中にあるすべての希望",
                    ch: "世界各处的每一份希望",
                    ko: "세상 곳곳의 모든 희망"
                },
                d: 155.8
            },
            {
                t: "Take my hand",
                translationMode: "en",
                tr: {
                    ja: "僕の手を取って",
                    ch: "牵起我的手",
                    ko: "내 손을 잡아"
                },
                d: 158.8
            },
            {
                t: "How long must we bear this sadness in the world this chaos",
                translationMode: "en",
                tr: {
                    ja: "この世界の悲しみと混沌に、僕たちはいつまで耐えればいいんだ？",
                    ch: "这世间的悲伤与混乱，我们还要承受多久？",
                    ko: "세상의 이 슬픔과 혼란을 우린 얼마나 더 견뎌야 할까?"
                },
                d: 163.8
            },
            {
                t: "We don't know what we should do",
                translationMode: "en",
                tr: {
                    ja: "僕たちはどうすればいいのか分からない",
                    ch: "我们不知道该怎么办",
                    ko: "우리는 무엇을 해야 할지 몰라"
                },
                d: 169.8
            },
            {
                t: "I believe that justice can be found",
                translationMode: "en",
                tr: {
                    ja: "正義はきっと見つかると信じている",
                    ch: "我相信终究能找到正义",
                    ko: "정의를 찾을 수 있다고 믿어"
                },
                d: 173.0
            },
            {
                t: "Be brave keep your chin up",
                translationMode: "en",
                tr: {
                    ja: "勇気を出して、顔を上げて",
                    ch: "勇敢一点，抬起头来",
                    ko: "용기를 내고 고개를 들어"
                },
                d: 175.9
            },
            {
                t: "Did you hit the cross roads in your life?",
                translationMode: "en",
                tr: {
                    ja: "人生の岐路に立ったことはあるか？",
                    ch: "你的人生是否走到了十字路口？",
                    ko: "네 인생에서 갈림길에 선 적 있어?"
                },
                d: 178.4
            },
            {
                t: "You don't know, Nobody knows",
                translationMode: "en",
                tr: {
                    ja: "君にも分からない、誰にも分からない",
                    ch: "你不知道，没有人知道",
                    ko: "넌 몰라, 아무도 몰라"
                },
                d: 182.0
            },
            {
                t: "",
                tr: {
                    ja: "",
                    ch: "",
                    ko: ""
                },
                d: 188.0
            },
            {
                t: "souzou glide rage oto iji&time\n想像(そうぞう) Glide Rage 音(おと) 意地(いじ)&time",
                tr: {
                    en: "Imagined glide, rage, sound, pride & time",
                    ch: "想象、滑翔、愤怒、声音、意志与时间",
                    ko: "상상, 활공, 분노, 소리, 의지와 시간"
                },
                d: 198.9
            },
            {
                t: "gokai aru doa ni zero ga katari kaketa\n誤(ご)解(かい)あるドアにゼロが語(かた)りかけた",
                tr: {
                    en: "Zero began speaking to a door of misunderstandings",
                    ch: "零开始向一扇充满误解的门诉说",
                    ko: "오해로 가득한 문에 제로가 말을 걸기 시작했어"
                },
                d: 204.4
            },
            {
                t: "tokei daita hito no sekai\n時(と)計(けい)抱(だ)いた人(ひと)の世(せ)界(かい)",
                tr: {
                    en: "The world of the person holding a clock",
                    ch: "怀抱时钟之人的世界",
                    ko: "시계를 품은 사람의 세계"
                },
                d: 210.7
            },
            {
                t: "mirai egaku koodo tachi\n未(み)来(らい)描(えが)くコード達(たち)",
                tr: {
                    en: "The codes that envision the future",
                    ch: "描绘未来的代码们",
                    ko: "미래를 그리는 코드들"
                },
                d: 214.1
            },
            {
                t: "tada onaji basho ni mukatte\nただ同(おな)じ場(ば)所(しょ)に向(む)かって",
                tr: {
                    en: "Heading toward the same place",
                    ch: "朝着同一个地方前进",
                    ko: "그저 같은 곳을 향해 나아가"
                },
                d: 218.1
            },
            {
                t: "how long must we bear this sadness in the world this chaos",
                translationMode: "en",
                tr: {
                    ja: "この世界の悲しみと混沌に、僕たちはいつまで耐えればいいんだ？",
                    ch: "这世间的悲伤与混乱，我们还要承受多久？",
                    ko: "세상의 이 슬픔과 혼란을 우린 얼마나 더 견뎌야 할까?"
                },
                d: 225.9
            },
            {
                t: "kienai muimina dead\n消(き)えない無意味(むいみ)なDEAD",
                tr: {
                    en: "A meaningless DEAD that will never fade",
                    ch: "永不消失的无意义 DEAD",
                    ko: "사라지지 않는 무의미한 DEAD"
                },
                d: 232.0
            },
            {
                t: "shi ni kazarareta giji no wa\n詩(し)に飾(かざ)られた疑似(ぎじ)の輪(わ)",
                tr: {
                    en: "A false ring adorned with poetry",
                    ch: "被诗句装饰的虚幻之环",
                    ko: "시로 장식된 허상의 고리"
                },
                d: 235.1
            },
            {
                t: "Be brave keep your chin up",
                translationMode: "en",
                tr: {
                    ja: "勇気を出して、顔を上げて",
                    ch: "勇敢一点，抬起头来",
                    ko: "용기를 내고 고개를 들어"
                },
                d: 238.1
            },
            {
                t: "Did you hit the cross roads in your life?",
                translationMode: "en",
                tr: {
                    ja: "人生の岐路に立ったことはあるか？",
                    ch: "你的人生是否走到了十字路口？",
                    ko: "네 인생에서 갈림길에 선 적 있어?"
                },
                d: 240.5
            },
            {
                t: "sutareta sutoreeto wo\n廃(すた)れたストレートを",
                tr: {
                    en: "A worn-out straight road",
                    ch: "一条破败的直路",
                    ko: "쇠락해 버린 직선 길을"
                },
                d: 244.0
            },
            {
                t: "how long must we bear this sadness in the world this chaos",
                translationMode: "en",
                tr: {
                    ja: "この世界の悲しみと混沌に、僕たちはいつまで耐えればいいんだ？",
                    ch: "这世间的悲伤与混乱，我们还要承受多久？",
                    ko: "세상의 이 슬픔과 혼란을 우린 얼마나 더 견뎌야 할까?"
                },
                d: 250.3
            },
            {
                t: "We don't know what we should do",
                translationMode: "en",
                tr: {
                    ja: "僕たちはどうすればいいのか分からない",
                    ch: "我们不知道该怎么办",
                    ko: "우리는 무엇을 해야 할지 몰라"
                },
                d: 256.4
            },
            {
                t: "I believe that justice can be found",
                translationMode: "en",
                tr: {
                    ja: "正義はきっと見つかると信じている",
                    ch: "我相信终究能找到正义",
                    ko: "정의를 찾을 수 있다고 믿어"
                },
                d: 259.4
            },
            {
                t: "Be brave keep your chin up",
                translationMode: "en",
                tr: {
                    ja: "勇気を出して、顔を上げて",
                    ch: "勇敢一点，抬起头来",
                    ko: "용기를 내고 고개를 들어"
                },
                d: 262.4
            },
            {
                t: "Did you hit the cross roads in your life?",
                translationMode: "en",
                tr: {
                    ja: "人生の岐路に立ったことはあるか？",
                    ch: "你的人生是否走到了十字路口？",
                    ko: "네 인생에서 갈림길에 선 적 있어?"
                },
                d: 265.0
            },
            {
                t: "You don't know, Nobody knows",
                translationMode: "en",
                tr: {
                    ja: "君にも分からない、誰にも分からない",
                    ch: "你不知道, 没有人知道",
                    ko: "넌 몰라, 아무도 몰라"
                },
                d: 268.5
            }
		]
	},
    lyric_reaper: {
		message: "♪ MUSIC [ SennaRin : Reaper ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "sora wo mioroshi nagara\n空(そら)を見下(みお)ろしながら",
                tr: {
                    en: "As I gaze down at the sky",
                    ch: "俯瞰着天空",
                    ko: "하늘을 내려다보며"
                },
                d: 0.0
            },
            {
                t: "toki wo miteta\n刻(とき)を見(み)てた",
                tr: {
                    en: "I was watching time pass",
                    ch: "静静地注视着时光",
                    ko: "시간의 흐름을 바라보고 있었어"
                },
                d: 2.3
            },
            {
                t: "kumoma wo yuu kyojitsu ni\n雲(くも)間(ま)を結(ゆ)う虚(きょ)実(じつ)に",
                tr: {
                    en: "Among the illusions and truths woven between the clouds",
                    ch: "在云隙间交织的虚实之中",
                    ko: "구름 사이로 엮여 드는 허상과 현실 속에"
                },
                d: 5.0
            },
            {
                t: "sen wa umoreteku\n線(せん)は埋(う)もれてく",
                tr: {
                    en: "The lines slowly fade away",
                    ch: "那些线条渐渐被掩埋",
                    ko: "선들은 점점 묻혀 가"
                },
                d: 7.4
            },
            {
                t: "hajime kara kimatteru\nはじめから決(き)まってる",
                tr: {
                    en: "It was destined from the very start",
                    ch: "从一开始就已注定",
                    ko: "처음부터 정해져 있었어"
                },
                d: 10.1
            },
            {
                t: "shuumatsu wo tadotteru\n終(しゅう)末(まつ)を辿(たど)ってる",
                tr: {
                    en: "I'm tracing the path toward the end",
                    ch: "我正沿着通往终末的路前行",
                    ko: "종말을 향한 길을 따라가고 있어"
                },
                d: 15.5
            },
            {
                t: "seijyaku ga taezu yubisashi suru\n静(せい)寂(じゃく)が絶(た)えず指(ゆび)差(さ)しする",
                tr: {
                    en: "The silence keeps pointing it out",
                    ch: "寂静不断地指向某处",
                    ko: "정적은 끊임없이 무언가를 가리키고 있어"
                },
                d: 20.8
            },
            {
                t: "kibou wa koko ni aru\n希(き)望(ぼう)は此処(ここ)に在(あ)る",
                tr: {
                    en: "Hope is right here",
                    ch: "希望就在这里",
                    ko: "희망은 바로 여기에 있어"
                },
                d: 26.1
            },
            {
                t: "boku no wagamama wo\n僕(ぼく)の我儘(わがまま)を",
                tr: {
                    en: "My selfish wishes",
                    ch: "我的任性",
                    ko: "나의 제멋대로인 바람을"
                },
                d: 30.9
            },
            {
                t: "sen no kuyami mo\n千(せん)の悔(く)やみも",
                tr: {
                    en: "And a thousand regrets",
                    ch: "还有千般悔恨",
                    ko: "수많은 후회마저도"
                },
                d: 33.5
            },
            {
                t: "kimi wa dakishimete wa\n君(きみ)は抱(だ)きしめては",
                tr: {
                    en: "You hold them close",
                    ch: "你将它们紧紧拥入怀中",
                    ko: "너는 그것들을 끌어안고"
                },
                d: 36.3
            },
            {
                t: "kore ga kokoro to sakenda\nこれが心(こころ)と叫(さけ)んだ",
                tr: {
                    en: "I cried out, 'This is my heart'",
                    ch: "我呐喊着：这就是我的心",
                    ko: "이것이 바로 마음이라고 외쳤어"
                },
                d: 38.2
            },
            {
                t: "donna kanjou mo\nどんな感(かん)情(じょう)も",
                tr: {
                    en: "Every kind of emotion",
                    ch: "无论怎样的情感",
                    ko: "어떤 감정이든"
                },
                d: 41.4
            },
            {
                t: "kimi ga erabu nara\n君(きみ)が選(えら)ぶなら",
                tr: {
                    en: "If it's what you choose",
                    ch: "只要是你选择的",
                    ko: "네가 선택한 것이라면"
                },
                d: 44.3
            },
            {
                t: "dareka kizutsukete mo\n誰(だれ)か傷(きず)つけても",
                tr: {
                    en: "Even if someone gets hurt",
                    ch: "即使会伤害到别人",
                    ko: "누군가에게 상처를 주더라도"
                },
                d: 47.0
            },
            {
                t: "nani mo ubawanai yo\n何(なに)も奪(うば)わないよ",
                tr: {
                    en: "I won't take anything away",
                    ch: "我不会夺走任何东西",
                    ko: "아무것도 빼앗지 않을게"
                },
                d: 49.0
            },
            {
                t: "Tada shinjiteru\nただ信(しん)じてる",
                tr: {
                    en: "I simply believe",
                    ch: "我只是坚信着",
                    ko: "그저 믿고 있어"
                },
                d: 51.0
            },
            {
                t: "mada kono te de\nまだこの手(て)で",
                tr: {
                    en: "With these hands, still",
                    ch: "依然想用这双手",
                    ko: "아직 이 두 손으로"
                },
                d: 55.1
            },
            {
                t: "mamoreru mono ga aru koto wo ima\n護(まも)れるものがあることを今(いま)",
                tr: {
                    en: "Now I know there's something I can protect",
                    ch: "如今我明白，还有值得守护的东西",
                    ko: "지금 지켜야 할 소중한 것이 있다는 걸"
                },
                d: 58.1
            },
            {
                t: "shinjiteru ah boku ni mo\n信(しん)じてる ah 僕(ぼく)にも",
                tr: {
                    en: "I believe, ah, even I can",
                    ch: "我相信，啊，就连我也能做到",
                    ko: "믿고 있어, ah 나에게도"
                },
                d: 63.5
            },
            {
                t: "tatta hitotsu no mamoritai mono\nたったひとつの護(まも)りたいもの",
                tr: {
                    en: "The one and only thing I want to protect",
                    ch: "那唯一想要守护的东西",
                    ko: "단 하나, 지키고 싶은 것"
                },
                d: 68.4
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: ""
                },
                d: 75.7
            },
            {
                t: "boku no wagamama wo\n僕(ぼく)の我儘(わがまま)を",
                tr: {
                    en: "My selfish wishes",
                    ch: "我的任性",
                    ko: "나의 제멋대로인 바람을"
                },
                d: 84.2
            },
            {
                t: "sen no kuyami mo\n千(せん)の悔(く)やみも",
                tr: {
                    en: "And a thousand regrets",
                    ch: "还有千般悔恨",
                    ko: "수많은 후회마저도"
                },
                d: 87.3
            },
            {
                t: "kimi wa dakishimete wa\n君(きみ)は抱(だ)きしめては",
                tr: {
                    en: "You hold them close",
                    ch: "你将它们紧紧拥入怀中",
                    ko: "너는 그것들을 끌어안고"
                },
                d: 89.3
            },
            {
                t: "kore ga kokoro to sakenda\nこれが心(こころ)と叫(さけ)んだ",
                tr: {
                    en: "I cried out, 'This is my heart'",
                    ch: "我呐喊着：这就是我的心",
                    ko: "이것이 바로 마음이라고 외쳤어"
                },
                d: 91.8
            },
            {
                t: "donna kanjou mo\nどんな感(かん)情(じょう)も",
                tr: {
                    en: "Every kind of emotion",
                    ch: "无论怎样的情感",
                    ko: "어떤 감정이든"
                },
                d: 95.0
            },
            {
                t: "kimi ga erabu nara\n君(きみ)が選(えら)ぶなら",
                tr: {
                    en: "If it's what you choose",
                    ch: "只要是你选择的",
                    ko: "네가 선택한 것이라면"
                },
                d: 97.4
            },
            {
                t: "dareka kizutsukete mo\n誰(だれ)か傷(きず)つけても",
                tr: {
                    en: "Even if someone gets hurt",
                    ch: "即使会伤害到别人",
                    ko: "누군가에게 상처를 주더라도"
                },
                d: 100.4
            },
            {
                t: "nani mo ubawanai yo\n何(なに)も奪(うば)わないよ",
                tr: {
                    en: "I won't take anything away",
                    ch: "我不会夺走任何东西",
                    ko: "아무것도 빼앗지 않을게"
                },
                d: 102.3
            },
            {
                t: "tada shinjiteru\nただ信(しん)じてる",
                tr: {
                    en: "I simply believe",
                    ch: "我只是坚信着",
                    ko: "그저 믿고 있어"
                },
                d: 104.5
            },
            {
                t: "mada kono te de\nまだこの手(て)で",
                tr: {
                    en: "With these hands, still",
                    ch: "依然想用这双手",
                    ko: "아직 이 두 손으로"
                },
                d: 108.4
            },
            {
                t: "mamoreru mono ga aru koto wo ima\n護(まも)れるものがあることを今(いま)",
                tr: {
                    en: "Now I know there's something I can protect",
                    ch: "如今我明白，还有值得守护的东西",
                    ko: "지금 지켜야 할 소중한 것이 있다는 걸"
                },
                d: 111.4
            },
            {
                t: "shinjiteru ah boku ni mo\n信(しん)じてる ah 僕(ぼく)にも",
                tr: {
                    en: "I believe, ah, even I can",
                    ch: "我相信，啊，就连我也能做到",
                    ko: "믿고 있어, ah 나에게도"
                },
                d: 116.8
            },
            {
                t: "tatta hitotsu no mamoritai mono\nたったひとつの護(まも)りたいもの",
                tr: {
                    en: "The one and only thing I want to protect",
                    ch: "那唯一想要守护的东西",
                    ko: "단 하나, 지키고 싶은 것"
                },
                d: 122.1
            }
		]
	},
    lyric_gold: {
		message: "♪ MUSIC [ EGOIST : Gold ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "Time to go",
                translationMode: "en",
                tr: {
                    ja: "さあ、行こう",
                    ch: "出发吧",
                    ko: "이제 떠날 시간이야"
                },
                d: 10.8
            },
            {
                t: "erabe unmei no bunkiro\n選(えら)べ 運命(うんめい)の分(ぶん)岐(き)路(ろ)",
                tr: {
                    en: "Choose your path at the crossroads of fate",
                    ch: "选择命运的分岔路",
                    ko: "운명의 갈림길에서 선택해"
                },
                d: 12.7
            },
            {
                t: "mada minu sekai e\nまだ見(み)ぬ世(せ)界(かい)へ",
                tr: {
                    en: "Toward a world yet unseen",
                    ch: "前往尚未见过的世界",
                    ko: "아직 보지 못한 세계를 향해"
                },
                d: 17.2
            },
            {
                t: "sakebe honnou inochitosu sonbou\n叫(さけ)べ本能(ほんのう) 命(いのち)賭(と)す存亡(そんぼう)",
                tr: {
                    en: "Let your instincts scream! Bet your life on survival",
                    ch: "呐喊吧，本能！赌上性命，为生存而战",
                    ko: "본능을 외쳐! 목숨을 걸고 생존을 쟁취해"
                },
                d: 20.2
            },
            {
                t: "honmono no jikkan donsoku ja noo\nホンモノの実感(じっかん) 鈍足(どんそく)じゃノー",
                tr: {
                    en: "Feel what's real — no time for moving slow",
                    ch: "感受真实，绝不拖泥带水",
                    ko: "진짜라는 걸 느껴, 느릿느릿 움직일 순 없어"
                },
                d: 24.0
            },
            {
                t: "onsoku yori hayaku mirai wo kirihirake\n音速(おんそく)より速(はや)く未(み)来(らい)を切(き)り拓(ひら)け",
                tr: {
                    en: "Carve out your future faster than the speed of sound",
                    ch: "以超越音速的速度开辟未来",
                    ko: "음속보다 빠르게 미래를 개척해"
                },
                d: 26.6
            },
            {
                t: "chokkan wo tayori ni susume go oh\n直(ちょっ)感(かん)を頼(たよ)りに進(すす)め go oh",
                tr: {
                    en: "Trust your instincts and keep moving, go on!",
                    ch: "跟随直觉继续前进，Go oh！",
                    ko: "직감을 믿고 앞으로 나아가, Go oh!"
                },
                d: 30.3
            },
            {
                t: "ano hi no omokage wo kasanete fumidashita\nあの日(ひ)の面影(おもかげ)を重(かさ)ねて踏(ふ)み出(だ)した",
                tr: {
                    en: "With memories of that day in my heart, I took a step forward",
                    ch: "怀揣着那一天的回忆，我迈出了脚步",
                    ko: "그날의 추억을 마음에 품고 한 걸음 내디뎠어"
                },
                d: 36.1
            },
            {
                t: "haado ni fight to the end\nハードに fight to the end",
                tr: {
                    en: "Fight hard until the very end",
                    ch: "奋战到底，绝不退缩",
                    ko: "끝까지 치열하게 싸워"
                },
                d: 41.5
            },
            {
                t: "attou shiro yo koeteken daro? kako\n圧倒(あっとう)しろよ 超(こ)えてけんだろ? 過去(かこ)",
                tr: {
                    en: "Overwhelm it! You can surpass your past, can't you?",
                    ch: "彻底压倒一切！你一定能超越过去，对吧？",
                    ko: "압도해 버려! 과거를 뛰어넘을 수 있잖아?"
                },
                d: 43.0
            },
            {
                t: "This is my story sore wa\nThis is my story それは",
                tr: {
                    en: "This is my story, and it is",
                    ch: "这是我的故事，而那就是",
                    ko: "이것은 나의 이야기, 그것은"
                },
                d: 47.0
            },
            {
                t: "kotae no nai monogatari kawari nante inai\n答(こた)えのない物(もの)語(がたり) 代(か)わりなんていない",
                tr: {
                    en: "A story with no right answer, and no one can take my place",
                    ch: "这是没有标准答案的故事，谁也无法取代我",
                    ko: "정답은 없는 이야기, 나를 대신할 사람은 없어"
                },
                d: 49.2
            },
            {
                t: "yokuatsu kara no freedom\n抑圧(よくあつ)からの freedom",
                tr: {
                    en: "Freedom from oppression",
                    ch: "挣脱压迫，追寻自由",
                    ko: "억압에서 벗어나 자유를 향해"
                },
                d: 55.2
            },
            {
                t: "tatta hitotsu kono mune no tamashii\nたった一(ひと)つ この胸(むね)の魂(たましい)",
                tr: {
                    en: "The one and only soul within my heart",
                    ch: "这颗心中独一无二的灵魂",
                    ko: "내 가슴속에 단 하나뿐인 영혼"
                },
                d: 58.2
            },
            {
                t: "shinjiru mono dake ga ikeru\n信(しん)じる者(もの)だけが行(い)ける",
                tr: {
                    en: "Only those who believe can make it there",
                    ch: "只有心怀信念的人才能抵达",
                    ko: "믿음을 가진 자만이 도달할 수 있어"
                },
                d: 61.2
            },
            {
                t: "kachi eru negai wa gold oh\n勝(か)ち得(え)る願(ねが)いは gold oh",
                tr: {
                    en: "The wish I fight to win is worth its weight in gold",
                    ch: "拼尽全力赢得的愿望，闪耀如黄金",
                    ko: "쟁취해 낼 소원은 황금처럼 빛나"
                },
                d: 63.5
            },
            {
                t: "jama suru yatsu wa ichibetsu kurete let's rock\n邪(じゃ)魔(ま)するやつは一瞥(いちべつ)くれて let's rock",
                tr: {
                    en: "Give one glance to anyone in your way, then let's rock",
                    ch: "给那些碍事的家伙一个眼神，然后尽情摇滚",
                    ko: "방해하는 녀석들에겐 눈길 한 번 주고, 이제 시작하자"
                },
                d: 68.4
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: ""
                },
                d: 73.9
            },
            {
                t: "Be yourself",
                translationMode: "en",
                tr: {
                    ja: "自分らしくあれ",
                    ch: "做你自己",
                    ko: "너답게 살아"
                },
                d: 85.9
            },
            {
                t: "kaero mieru keshiki wo\n変(か)えろ見(み)える景色(けしき)を",
                tr: {
                    en: "Change the world you see",
                    ch: "改变眼前所见的风景",
                    ko: "눈앞에 펼쳐진 풍경을 바꿔"
                },
                d: 87.5
            },
            {
                t: "todoku takami e\n届(とど)く高(たか)みへ",
                tr: {
                    en: "Reach for heights within your grasp",
                    ch: "向着触手可及的更高处",
                    ko: "손이 닿을 더 높은 곳을 향해"
                },
                d: 92.2
            },
            {
                t: "dokomademo tsukinukeru\nどこまでも突(つ)き抜(ぬ)ける",
                tr: {
                    en: "Break through every limit",
                    ch: "冲破一切界限，直达天际",
                    ko: "어디까지든 한계를 뚫고 나아가"
                },
                d: 95.2
            },
            {
                t: "kaunto one, two, three, four\nカウント one, two, three, four",
                tr: {
                    en: "Count it out: one, two, three, four",
                    ch: "倒数：一、二、三、四",
                    ko: "카운트, 원, 투, 쓰리, 포"
                },
                d: 98.3
            },
            {
                t: "jibun dake no tsuyosa wo\n自(じ)分(ぶん)だけの強(つよ)さを",
                tr: {
                    en: "A strength that's uniquely yours",
                    ch: "找到只属于自己的力量",
                    ko: "너만의 강인함을"
                },
                d: 99.9
            },
            {
                t: "dare ni mo ubawaranai\n誰(だれ)にも奪(うば)われない",
                tr: {
                    en: "Something no one can ever take away",
                    ch: "那是谁也无法夺走的东西",
                    ko: "그 누구도 빼앗을 수 없는 것"
                },
                d: 102.2
            },
            {
                t: "mind wakannakute ii\nMind わかんなくていい",
                tr: {
                    en: "It's okay if you don't understand your own mind",
                    ch: "不必弄懂内心的一切也没关系",
                    ko: "마음이 어떤 건지 몰라도 괜찮아"
                },
                d: 104.6
            },
            {
                t: "You know tadashisa wa\nYou know 正(ただ)しさは",
                tr: {
                    en: "You know, what is right...",
                    ch: "你知道，所谓的正确……",
                    ko: "너도 알잖아, 옳다는 건……"
                },
                d: 106.1
            },
            {
                t: "hakudou shitsuzuke tashikana mono e to\n拍動(はくどう)し続(つづ)け確(たし)かなものへと",
                tr: {
                    en: "Keep beating, reaching for something real",
                    ch: "心跳不息，朝着真实坚定的事物前进",
                    ko: "계속해서 뛰며 확실한 것을 향해 나아가"
                },
                d: 107.7
            },
            {
                t: "nani mo nain janai kono te wa mottetanda\n何(なに)もないんじゃない この手(て)は持(も)ってたんだ",
                tr: {
                    en: "It's not that I had nothing — I had these hands all along",
                    ch: "我并非一无所有，我一直拥有这双手",
                    ko: "아무것도 없었던 게 아니야, 내겐 이 두 손이 있었어"
                },
                d: 110.8
            },
            {
                t: "miete nai you ni shiteta hou ga raku datta mono\n見(み)えてないようにしてた方(ほう)が楽(らく)だったもの",
                tr: {
                    en: "Some things were easier to ignore than to face",
                    ch: "有些事情，假装看不见反而更轻松",
                    ko: "어떤 것들은 모른 척하는 편이 더 편했으니까"
                },
                d: 116.5
            },
            {
                t: "Break up",
                translationMode: "en",
                tr: {
                    ja: "打ち破れ",
                    ch: "打破一切",
                    ko: "부숴 버려"
                },
                d: 119.4
            },
            {
                t: "oogon ni kagayaku kokoro ga arunda\n黄金(おうごん)に輝(かがや)く心(こころ)があるんだ",
                tr: {
                    en: "There's a heart that shines like gold",
                    ch: "有一颗闪耀着黄金光芒的心",
                    ko: "황금처럼 빛나는 마음이 있어"
                },
                d: 123.2
            },
            {
                t: "aruite kita michi koso ga\n歩(ある)いてきた道(みち)こそが",
                tr: {
                    en: "The very road I've traveled...",
                    ch: "一路走来的这条路，正是……",
                    ko: "지금까지 걸어온 그 길이야말로……"
                },
                d: 131.8
            },
            {
                t: "This is my story sore wa\nThis is my story それは",
                tr: {
                    en: "This is my story, and it is",
                    ch: "这是我的故事，而那就是",
                    ko: "이것은 나의 이야기, 그것은"
                },
                d: 133.9
            },
            {
                t: "sekai de hitotsu no akashi katachi naki kagayaki\n世(せ)界(かい)で一(ひと)つの証(あかし) 形(かたち)なき輝(かがや)き",
                tr: {
                    en: "A one-of-a-kind proof, a light without form",
                    ch: "世上独一无二的证明，无形却耀眼的光芒",
                    ko: "세상에 단 하나뿐인 증표, 형태 없는 빛"
                },
                d: 136.2
            },
            {
                t: "yuuretsu janai sekaisen\n優劣(ゆうれつ)じゃない世(せ)界(かい)線(せん)",
                tr: {
                    en: "A world where it's not about who's better",
                    ch: "一个不以优劣论高下的世界线",
                    ko: "우열을 가리는 것이 아닌 세계선"
                },
                d: 142.1
            },
            {
                t: "kurayami de kono mune no tamashii\n暗闇(くらやみ)でこの胸(むね)の魂(たましい)",
                tr: {
                    en: "In the darkness, the soul within my heart",
                    ch: "黑暗之中，胸口深处的灵魂",
                    ko: "어둠 속에서 가슴속 영혼이"
                },
                d: 145.1
            },
            {
                t: "sono iro wa mabayui hodo tsuyoku\nその色(いろ)は眩(まばゆ)いほど強(つよ)く",
                tr: {
                    en: "Its color shines with blinding strength",
                    ch: "那色彩耀眼得令人目眩，光芒无比强烈",
                    ko: "그 빛깔은 눈부실 만큼 강렬하게 빛나"
                },
                d: 148.1
            },
            {
                t: "negatta gold oh\n願(ねが)った gold oh",
                tr: {
                    en: "The gold I wished for, oh",
                    ch: "我所期盼的黄金，Oh",
                    ko: "내가 바라왔던 황금, Oh"
                },
                d: 151.1
            },
            {
                t: "futeki na emi de ichibetsu kurete let's rock\n不(ふ)敵(てき)な笑(え)みで一瞥(いちべつ)くれて let's rock",
                tr: {
                    en: "Flash a fearless grin, give them a glance, and let's rock",
                    ch: "露出无畏的笑容，轻蔑一瞥，然后尽情摇滚",
                    ko: "두려움 없는 미소로 한 번 쓱 바라보고, 이제 시작하자"
                },
                d: 155.5
            }
		]
	},
    lyric_cage: {
		message: "♪ MUSIC [ 澤野弘之,Tielie : Cage ]",
		style: LYRIC_DEFAULTS_EN,
		lines: [
			{
                t: "Tired of being rescued 'cause it's just a gilded cage",
                tr: {
                    ja: "救われることにはもううんざりだ それはただの金色の檻だから",
                    ch: "我受够了被人拯救，因为那不过是座镀金的牢笼",
                    ko: "구원받는 것도 이제 지긋지긋해, 그건 그저 금빛 감옥일 뿐이니까",
                },
                d: 22.7
            },
            {
                t: "I must make amends for all the mess my elders made",
                tr: {
                    ja: "先人たちが残した過ちを すべて償わなければ",
                    ch: "长辈们留下的烂摊子，必须由我来收拾",
                    ko: "선대가 저지른 잘못은 내가 모두 바로잡아야 해",
                },
                d: 28.3
            },
            {
                t: "I was born to lead you all away from your crusade",
                tr: {
                    ja: "君たちをその聖戦から救い出すために 私は生まれてきた",
                    ch: "我生来就是要带你们脱离这场圣战",
                    ko: "너희를 그 성전에서 벗어나게 하려고 난 태어났어",
                },
                d: 34.1
            },
            {
                t: "Nations held in anguish had me boiling with a rage",
                tr: {
                    ja: "苦しみにあえぐ国々を見て 私の怒りは燃え上がった",
                    ch: "看着饱受苦难的国家，我心中的怒火熊熊燃起",
                    ko: "고통에 신음하는 나라들을 보며 내 분노는 타올랐어",
                },
                d: 40.2
            },
            {
                t: "Ordinary life alluded me",
                tr: {
                    ja: "ありふれた日常は 私には手の届かないものだった",
                    ch: "平凡的生活始终与我无缘",
                    ko: "평범한 일상은 내게 허락되지 않았어",
                },
                d: 45.2
            },
            {
                t: "For my duty you are losing me",
                tr: {
                    ja: "使命を果たすために 私は君のもとを離れていく",
                    ch: "为了履行我的使命，你终将失去我",
                    ko: "내 사명을 다하려면 너와 멀어질 수밖에 없어",
                },
                d: 48.1
            },
            {
                t: "You are one of my few weaknesses",
                tr: {
                    ja: "君は私にとって数少ない弱みの一つ",
                    ch: "你是我为数不多的软肋之一",
                    ko: "너는 내 몇 안 되는 약점 중 하나야",
                },
                d: 51.2
            },
            {
                t: "But this girl has deep allegiances",
                tr: {
                    ja: "それでもこの少女には 譲れない忠義がある",
                    ch: "但这个女孩心中有着坚定不移的忠诚",
                    ko: "하지만 이 소녀에게는 결코 저버릴 수 없는 신념이 있어",
                },
                d: 54.0
            },
            {
                t: "In the meantime the shields are down",
                tr: {
                    ja: "その間に 守りはすっかり失われた",
                    ch: "与此同时，防护屏障已经失效",
                    ko: "그사이 방어막은 이미 무너졌어",
                },
                d: 57.6
            },
            {
                t: "I'm in a spacial place",
                tr: {
                    ja: "私は特別な空間にいる",
                    ch: "我身处一个特殊的空间",
                    ko: "나는 특별한 공간에 있어",
                },
                d: 62.1
            },
            {
                t: "Survivor",
                tr: {
                    ja: "生き残った者",
                    ch: "幸存者",
                    ko: "살아남은 자",
                },
                d: 64.7
            },
            {
                t: "Can you see my frozen dream?",
                tr: {
                    ja: "凍りついた私の夢が見える？",
                    ch: "你看得见我那冰封的梦想吗？",
                    ko: "얼어붙은 내 꿈이 보이니?",
                },
                d: 67.2
            },
            {
                t: "My frozen dream can never be",
                tr: {
                    ja: "私の凍りついた夢は決して叶わない",
                    ch: "我那冰封的梦想，终究无法实现",
                    ko: "얼어붙은 내 꿈은 결코 이루어질 수 없어",
                },
                d: 72.2
            },
            {
                t: "It is a paradox, you see",
                tr: {
                    ja: "ほら それは矛盾しているんだ",
                    ch: "你看，这本身就是个悖论",
                    ko: "이건 모순이야, 그렇지?",
                },
                d: 76.0
            },
            {
                t: "Such a frozen dream",
                tr: {
                    ja: "そんな凍りついた夢",
                    ch: "如此冰封的梦",
                    ko: "그렇게 얼어붙은 꿈",
                },
                d: 81.2
            },
            {
                t: "Such a frozen dream can never be",
                tr: {
                    ja: "そんな凍りついた夢は決して叶わない",
                    ch: "如此冰封的梦，终究无法实现",
                    ko: "그렇게 얼어붙은 꿈은 결코 이루어질 수 없어",
                },
                d: 84.0
            },
            {
                t: "Never be",
                tr: {
                    ja: "決して叶わない",
                    ch: "永远无法实现",
                    ko: "결코 이루어질 수 없어",
                },
                d: 87.9
            },
            {
                t: "Waited for a century, It's only gotten worse",
                tr: {
                    ja: "百年もの間待ち続けたのに 状況は悪くなるばかり",
                    ch: "苦等了整整一个世纪，换来的却是每况愈下",
                    ko: "한 세기를 기다렸건만 상황은 나빠지기만 했어",
                },
                d: 92.0
            },
            {
                t: "People want to stop me when I try to lift the curse",
                tr: {
                    ja: "呪いを解こうとするたびに 人々は私を止めようとする",
                    ch: "每当我想要解除诅咒，人们就想方设法阻止我",
                    ko: "저주를 풀려고 할 때마다 사람들은 나를 막으려 해",
                },
                d: 97.6
            },
            {
                t: "We are isolated and in close proximity",
                tr: {
                    ja: "私たちは孤立しながらも すぐそばにいる",
                    ch: "我们彼此隔绝，却又近在咫尺",
                    ko: "우린 서로 고립된 채로도 아주 가까이 있어",
                },
                d: 103.5
            },
            {
                t: "Sisters and our brothers living in this galaxy",
                tr: {
                    ja: "この銀河に生きる姉妹たち そして兄弟たち",
                    ch: "生活在这片银河中的姐妹与兄弟们",
                    ko: "이 은하에 살아가는 자매들과 형제들",
                },
                d: 109.2
            },
            {
                t: "Ordinary life alluded me",
                tr: {
                    ja: "ありふれた日常は 私には手の届かないものだった",
                    ch: "平凡的生活始终与我无缘",
                    ko: "평범한 일상은 내게 허락되지 않았어",
                },
                d: 114.6
            },
            {
                t: "Was it worth it just for saving me?",
                tr: {
                    ja: "私一人を救うために そこまでする価値があったの？",
                    ch: "只是为了救我一个人，这一切真的值得吗？",
                    ko: "고작 나 하나를 구하려고 그 모든 걸 감수할 가치가 있었을까?",
                },
                d: 117.6
            },
            {
                t: "You are one of my few weaknesses",
                tr: {
                    ja: "君は私にとって数少ない弱みの一つ",
                    ch: "你是我为数不多的软肋之一",
                    ko: "너는 내 몇 안 되는 약점 중 하나야",
                },
                d: 120.5
            },
            {
                t: "But this girl has deep allegiances",
                tr: {
                    ja: "それでもこの少女には 譲れない忠義がある",
                    ch: "但这个女孩心中有着坚定不移的忠诚",
                    ko: "하지만 이 소녀에게는 결코 저버릴 수 없는 신념이 있어",
                },
                d: 123.3
            },
            {
                t: "In the meantime the shields are down",
                tr: {
                    ja: "その間に 守りはすっかり失われた",
                    ch: "与此同时，防护屏障已经失效",
                    ko: "그사이 방어막은 이미 무너졌어",
                },
                d: 127.1
            },
            {
                t: "I'm in a spacial place",
                tr: {
                    ja: "私は特別な空間にいる",
                    ch: "我身处一个特殊的空间",
                    ko: "나는 특별한 공간에 있어",
                },
                d: 131.2
            },
            {
                t: "Survivor",
                tr: {
                    ja: "生き残った者",
                    ch: "幸存者",
                    ko: "살아남은 자",
                },
                d: 134.2
            },
            {
                t: "Can you see",
                tr: {
                    ja: "見える？",
                    ch: "你看得见吗",
                    ko: "보이니?",
                },
                d: 136.4
            },
            {
                t: "My frozen dream?",
                tr: {
                    ja: "私の凍りついた夢が？",
                    ch: "我那冰封的梦想？",
                    ko: "얼어붙은 내 꿈이?",
                },
                d: 139.0
            },
            {
                t: "My frozen dream can never be",
                tr: {
                    ja: "私の凍りついた夢は決して叶わない",
                    ch: "我那冰封的梦想，终究无法实现",
                    ko: "얼어붙은 내 꿈은 결코 이루어질 수 없어",
                },
                d: 141.8
            },
            {
                t: "It is a paradox you see",
                tr: {
                    ja: "ほら それは矛盾しているんだ",
                    ch: "你看，这本身就是个悖论",
                    ko: "이건 모순이야, 그렇지?",
                },
                d: 145.4
            },
            {
                t: "Such a frozen dream",
                tr: {
                    ja: "そんな凍りついた夢",
                    ch: "如此冰封的梦",
                    ko: "그렇게 얼어붙은 꿈",
                },
                d: 150.4
            },
            {
                t: "Such a frozen dream can never pass",
                tr: {
                    ja: "そんな凍りついた夢は決して消え去らない",
                    ch: "如此冰封的梦境，永远不会消散",
                    ko: "그렇게 얼어붙은 꿈은 결코 사라지지 않아",
                },
                d: 153.3
            },
            {
                t: "This event horizon",
                tr: {
                    ja: "この事象の地平線",
                    ch: "这道事件视界",
                    ko: "이 사건의 지평선",
                },
                d: 157.3
            },
            {
                t: "We've such a golden dream",
                tr: {
                    ja: "私たちには こんなにも輝く夢がある",
                    ch: "我们拥有如此璀璨的梦想",
                    ko: "우리에게는 이토록 찬란한 꿈이 있어",
                },
                d: 161.2
            },
            {
                t: "Such a golden dream can never last",
                tr: {
                    ja: "こんなにも輝く夢も 永遠には続かない",
                    ch: "如此璀璨的梦想，终究无法长久",
                    ko: "그토록 찬란한 꿈도 영원히 이어지진 못해",
                },
                d: 165.0
            },
            {
                t: "My burden lifted",
                tr: {
                    ja: "重荷から解き放たれた",
                    ch: "我终于卸下了重担",
                    ko: "마침내 무거운 짐을 내려놓았어",
                },
                d: 168.8
            },
            {
                t: "I am free",
                tr: {
                    ja: "私は自由だ",
                    ch: "我自由了",
                    ko: "난 이제 자유야",
                },
                d: 171.2
            },
            {
                t: "Such a foolish dream",
                tr: {
                    ja: "なんて愚かな夢",
                    ch: "多么愚蠢的梦",
                    ko: "참으로 어리석은 꿈",
                },
                d: 173.7
            },
            {
                t: "Such a foolish dream can never be",
                tr: {
                    ja: "そんな愚かな夢は決して叶わない",
                    ch: "如此愚蠢的梦，终究无法实现",
                    ko: "그토록 어리석은 꿈은 결코 이루어질 수 없어",
                },
                d: 176.5
            },
            {
                t: "Breaks my mind just tryin' to see",
                tr: {
                    ja: "真実を見極めようとするだけで 心が壊れそうになる",
                    ch: "光是想看清这一切，就足以让我精神崩溃",
                    ko: "그저 진실을 보려는 것만으로도 정신이 무너질 것 같아",
                },
                d: 180.7
            },
            {
                t: "Is there hope anywhere?",
                tr: {
                    ja: "どこかに希望は残っているの？",
                    ch: "这世上还有希望吗？",
                    ko: "어디에도 희망은 남아 있지 않을까?",
                },
                d: 184.0
            },
            {
                t: "Is there love here anywhere?",
                tr: {
                    ja: "この場所に愛は残っているの？",
                    ch: "这里还存在着爱吗？",
                    ko: "이곳엔 아직 사랑이 남아 있을까?",
                },
                d: 189.7
            },
            {
                t: "",
                tr: {
                    ja: "",
                    ch: "",
                    ko: "",
                },
                d: 196.7
            },
            {
                t: "Can you hear my rusted heart?",
                tr: {
                    ja: "錆びついた私の心の声が聞こえる？",
                    ch: "你能听见我那颗锈迹斑斑的心吗？",
                    ko: "녹슬어 버린 내 마음의 소리가 들리니?",
                },
                d: 206.4
            },
            {
                t: "For you it just might fall apart",
                tr: {
                    ja: "君のためなら すべて壊れてしまうかもしれない",
                    ch: "为了你，一切或许都会分崩离析",
                    ko: "너를 위해서라면 모든 게 무너져 내릴지도 몰라",
                },
                d: 211.2
            },
            {
                t: "My hope is broken",
                tr: {
                    ja: "私の希望は打ち砕かれた",
                    ch: "我的希望已经破灭",
                    ko: "내 희망은 산산이 부서졌어",
                },
                d: 215.2
            },
            {
                t: "Can you see such a golden dream?",
                tr: {
                    ja: "こんなにも輝く夢が見える？",
                    ch: "你看得见如此璀璨的梦想吗？",
                    ko: "이토록 찬란한 꿈이 보이니?",
                },
                d: 217.4
            },
            {
                t: "Such a frozen dream can never pass",
                tr: {
                    ja: "そんな凍りついた夢は決して消え去らない",
                    ch: "如此冰封的梦境，永远不会消散",
                    ko: "그렇게 얼어붙은 꿈은 결코 사라지지 않아",
                },
                d: 223.0
            },
            {
                t: "This event horizon",
                tr: {
                    ja: "この事象の地平線",
                    ch: "这道事件视界",
                    ko: "이 사건의 지평선",
                },
                d: 226.9
            },
            {
                t: "We've such a golden dream",
                tr: {
                    ja: "私たちには こんなにも輝く夢がある",
                    ch: "我们拥有如此璀璨的梦想",
                    ko: "우리에게는 이토록 찬란한 꿈이 있어",
                },
                d: 230.4
            },
            {
                t: "Such a golden dream can never last",
                tr: {
                    ja: "こんなにも輝く夢も 永遠には続かない",
                    ch: "如此璀璨的梦想，终究无法长久",
                    ko: "그토록 찬란한 꿈도 영원히 이어지진 못해",
                },
                d: 234.3
            },
            {
                t: "My burden lifted",
                tr: {
                    ja: "重荷から解き放たれた",
                    ch: "我终于卸下了重担",
                    ko: "마침내 무거운 짐을 내려놓았어",
                },
                d: 238.2
            },
            {
                t: "I am free",
                tr: {
                    ja: "私は自由だ",
                    ch: "我自由了",
                    ko: "난 이제 자유야",
                },
                d: 240.5
            },
            {
                t: "Such a foolish dream",
                tr: {
                    ja: "なんて愚かな夢",
                    ch: "多么愚蠢的梦",
                    ko: "참으로 어리석은 꿈",
                },
                d: 243.0
            },
            {
                t: "Such a foolish dream can never be",
                tr: {
                    ja: "そんな愚かな夢は決して叶わない",
                    ch: "如此愚蠢的梦，终究无法实现",
                    ko: "그토록 어리석은 꿈은 결코 이루어질 수 없어",
                },
                d: 245.9
            },
            {
                t: "Breaks my mind just tryin' to see",
                tr: {
                    ja: "真実を見極めようとするだけで 心が壊れそうになる",
                    ch: "光是想看清这一切，就足以让我精神崩溃",
                    ko: "그저 진실을 보려는 것만으로도 정신이 무너질 것 같아",
                },
                d: 250.2
            },
            {
                t: "Is there hope anywhere?",
                tr: {
                    ja: "どこかに希望は残っているの？",
                    ch: "这世上还有希望吗？",
                    ko: "어디에도 희망은 남아 있지 않을까?",
                },
                d: 253.2
            },
            {
                t: "Is there love here anywhere?",
                tr: {
                    ja: "この場所に愛は残っているの？",
                    ch: "这里还存在着爱吗？",
                    ko: "이곳엔 아직 사랑이 남아 있을까?",
                },
                d: 259.1
            },
            {
                t: "Is there faith anywhere?",
                tr: {
                    ja: "どこかに信じられるものはあるの？",
                    ch: "这世上还有值得相信的东西吗？",
                    ko: "어디엔가 믿을 만한 것이 남아 있을까?",
                },
                d: 264.9
            },
            {
                t: "Just a crumb here anywhere?",
                tr: {
                    ja: "ここにはほんのわずかでも残っていないの？",
                    ch: "这里哪怕只剩下一点点也好，还有吗？",
                    ko: "이곳엔 아주 작은 희망 한 조각조차 남아 있지 않을까?",
                },
                d: 270.4
            }
		]
	},
    lyric_sini: {
		message: "♪ MUSIC [ 麻枝 准,やなぎなぎ : 死にゆく季節のきみへ ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "kaze ni sekitaterare\n風(かぜ)に急(せ)き立(た)てられ",
                tr: {
                    en: "Urged onward by the wind",
                    ch: "被风催促着向前",
                    ko: "바람에 떠밀리듯 서둘러"
                },
                d: 25.6
            },
            {
                t: "midori wo nasu sakamichi wo\n緑(みどり)をなす坂道(さかみち)を",
                tr: {
                    en: "Along the hillside road covered in green",
                    ch: "沿着绿意盎然的坡道",
                    ko: "초록빛으로 물든 언덕길을"
                },
                d: 31.5
            },
            {
                t: "koroge ochiru you ni hashitta\n転(ころ)げ落(お)ちるように走(はし)った",
                tr: {
                    en: "I ran as if tumbling downhill",
                    ch: "仿佛一路翻滚而下般奔跑",
                    ko: "굴러떨어지듯 내달렸어"
                },
                d: 37.4
            },
            {
                t: "tooi omoide\n遠(とお)い思(おも)い出(で)",
                tr: {
                    en: "A distant memory",
                    ch: "遥远的回忆",
                    ko: "아득한 추억"
                },
                d: 42.8
            },
            {
                t: "shitteru ka na? Himeta kono koi wo\n知(し)ってるかな? 秘(ひ)めたこの恋(こい)を",
                tr: {
                    en: "I wonder if you know about this love I've kept hidden",
                    ch: "你是否知道？这份深藏心底的爱恋",
                    ko: "알고 있을까? 가슴속에 숨겨 둔 이 사랑을"
                },
                d: 49.1
            },
            {
                t: "shitteru ka na? Harisake sou na koto\n知(し)ってるかな? 張(は)り裂(さ)けそうなこと",
                tr: {
                    en: "I wonder if you know how my heart feels like it's about to burst",
                    ch: "你是否知道？我的心快要碎裂了",
                    ko: "알고 있을까? 가슴이 터질 것만 같다는 걸"
                },
                d: 54.9
            },
            {
                t: "kimi dake ga kisetsu ni torawarete\n君(きみ)だけが季(き)節(せつ)に囚(とら)われて",
                tr: {
                    en: "Only you remain trapped in that season",
                    ch: "只有你仍被困在那个季节里",
                    ko: "너만이 그 계절에 갇힌 채로"
                },
                d: 65.3
            },
            {
                t: "hidamari no benchi de\n陽(ひ)だまりのベンチで",
                tr: {
                    en: "On a bench bathed in sunlight",
                    ch: "坐在洒满阳光的长椅上",
                    ko: "햇살이 내려앉은 벤치에서"
                },
                d: 70.2
            },
            {
                t: "ima mo mata utatane shiterunda\n今(いま)もまたうたた寝(ね)してるんだ",
                tr: {
                    en: "Even now, you're dozing off once again",
                    ch: "如今也依旧在那里打着盹",
                    ko: "지금도 또 꾸벅꾸벅 졸고 있어"
                },
                d: 73.0
            },
            {
                t: "futari wa sayonara wo\nふたりはさよならを",
                tr: {
                    en: "The two of us, to say goodbye",
                    ch: "我们两人，为了说出再见",
                    ko: "두 사람은 작별을"
                },
                d: 79.0
            },
            {
                t: "yuu tame deattanda\n言(ゆ)うため出逢(であ)ったんだ",
                tr: {
                    en: "We met for that very reason",
                    ch: "才相遇于此",
                    ko: "말하기 위해 만났던 거야"
                },
                d: 81.8,
            },
            {
                t: "sore dake no koto nanda\nそれだけのことなんだ",
                tr: {
                    en: "That's all there is to it",
                    ch: "仅此而已",
                    ko: "그게 전부야"
                },
                d: 84.8          
            },
            {
                t: "asa ni wa wasure tai wo shimeru\n朝(あさ)には忘(わす)れタイを締(し)める",
                tr: {
                    en: "In the morning, I forget and tie my necktie",
                    ch: "到了早晨，忘却一切，系上领带",
                    ko: "아침이 오면 잊고 넥타이를 매"
                },
                d: 87.7
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: ""
                },
                d: 95.7
            },
            {
                t: "kira kira to shita me ni\nキラキラとした目(め)に",
                tr: {
                    en: "In those sparkling eyes",
                    ch: "在那双闪闪发亮的眼眸中",
                    ko: "반짝반짝 빛나는 눈에"
                },
                d: 107.6
            },
            {
                t: "sarasara no kami yurashita\nサラサラの髪(かみ)揺(ゆ)らした",
                tr: {
                    en: "Your silky hair swayed gently",
                    ch: "轻轻摇曳着柔顺的发丝",
                    ko: "찰랑이는 머리카락을 흔들었어"
                },
                d: 113.5
            },
            {
                t: "soko de jikan wa tomatteiru\nそこで時(じ)間(かん)は止(と)まっている",
                tr: {
                    en: "Time has stood still there",
                    ch: "时间就此停驻",
                    ko: "그곳에서 시간은 멈춰 있어"
                },
                d: 119.4
            },
            {
                t: "sekai wa makka ni moeta\n世(せ)界(かい)は真(ま)っ赤(か)に燃(も)えた",
                tr: {
                    en: "The world burned a brilliant crimson",
                    ch: "世界燃烧成一片鲜红",
                    ko: "세상은 새빨갛게 불타올랐어"
                },
                d: 124.8
            },
            {
                t: "shitteru ka na? Kono monogatari wo\n知(し)ってるかな? この物(もの)語(がたり)を",
                tr: {
                    en: "I wonder if you know this story",
                    ch: "你是否知道这个故事",
                    ko: "알고 있을까? 이 이야기를"
                },
                d: 131.1
            },
            {
                t: "shitteru ka na? Sono owarasekata wo\n知(し)ってるかな? その終(お)わらせ方(かた)を",
                tr: {
                    en: "I wonder if you know how it ends",
                    ch: "你是否知道该如何让它落幕",
                    ko: "알고 있을까? 그 이야기를 끝내는 방법을"
                },
                d: 136.7
            },
            {
                t: "kimi dake ga kisetsu ni torawarete\n君(きみ)だけが季(き)節(せつ)に囚(とら)われて",
                tr: {
                    en: "Only you remain trapped in that season",
                    ch: "只有你仍被困在那个季节里",
                    ko: "너만이 그 계절에 갇힌 채로"
                },
                d: 144.2
            },
            {
                t: "atsusa de toketeyuku\n暑(あつ)さで溶(と)けてゆく",
                tr: {
                    en: "Melting away in the heat",
                    ch: "在炎热中逐渐融化",
                    ko: "더위에 녹아내려"
                },
                d: 149.2
            },
            {
                t: "aisu wo ima mo hoo batte irunda\nアイスを今(いま)もほおばっているんだ",
                tr: {
                    en: "Even now, you're still devouring ice cream",
                    ch: "如今也依然大口吃着冰淇淋",
                    ko: "지금도 여전히 아이스크림을 한입 가득 먹고 있어"
                },
                d: 152.2
            },
            {
                t: "douka wasurenaide\nどうか忘(わす)れないで",
                tr: {
                    en: "Please, don't forget",
                    ch: "请你千万不要忘记",
                    ko: "부디 잊지 말아 줘"
                },
                d: 158.2
            },
            {
                t: "sono hitomi no oku ni\nその瞳(ひとみ)の奥(おく)に",
                tr: {
                    en: "Deep within those eyes",
                    ch: "在那双眼眸的深处",
                    ko: "그 눈동자 깊은 곳에"
                },
                d: 161.0
            },
            {
                t: "boku wo fuuji komete\n僕(ぼく)を封(ふう)じ込(こ)めて",
                tr: {
                    en: "Seal me away inside",
                    ch: "将我封存在其中",
                    ko: "나를 가둬 줘"
                },
                d: 164.0
            },
            {
                t: "yuki ga matte mo\n雪(ゆき)が舞(ま)っても",
                tr: {
                    en: "Even when the snow dances",
                    ch: "即使雪花纷飞",
                    ko: "눈이 흩날려도"
                },
                d: 167.0
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: ""
                },
                d: 172.5
            },
            {
                t: "kimi dake ga kisetsu ni torawarete\n君(きみ)だけが季(き)節(せつ)に囚(とら)われて",
                tr: {
                    en: "Only you remain trapped in that season",
                    ch: "只有你仍被困在那个季节里",
                    ko: "너만이 그 계절에 갇힌 채로"
                },
                d: 180.7
            },
            {
                t: "kogarashi ga fuku naka\n木枯(こが)らしが吹(ふ)く中(なか)",
                tr: {
                    en: "Amid the blowing winter winds",
                    ch: "在寒风呼啸之中",
                    ko: "찬 겨울바람이 부는 가운데"
                },
                d: 186.4
            },
            {
                t: "debushou made hon wo yonde irunda\n出(で)不(ぶ)精(しょう)まで本(ほん)を読(よ)んでいるんだ",
                tr: {
                    en: "Even a homebody is spending time reading books",
                    ch: "就连不爱出门的人也在读着书",
                    ko: "밖에 잘 나가지 않는 사람마저 책을 읽고 있어"
                },
                d: 189.4
            },
            {
                t: "tonari ni moguri konde itsumademo\n隣(となり)に潜(もぐ)り込(こ)んで",
                tr: {
                    en: "Crawling in beside you",
                    ch: "悄悄钻到你身边",
                    ko: "네 곁으로 파고들어"
                },
                d: 195.6
            },
            {
                t: "itsumademo nukunuku\nいつまでもぬくぬく",
                tr: {
                    en: "To stay warm and cozy forever",
                    ch: "想要永远暖洋洋地",
                    ko: "언제까지나 포근하게"
                },
                d: 198.7
            },
            {
                t: "shiteitai dake datta\nしていたいだけだった",
                tr: {
                    en: "That's all I ever wanted",
                    ch: "我只是想一直这样下去",
                    ko: "그저 그렇게 있고 싶었을 뿐이야"
                },
                d: 202.0
            },
            {
                t: "kimi dake ga\n君(きみ)だけが",
                tr: {
                    en: "Only you",
                    ch: "只有你",
                    ko: "오직 너만이"
                },
                d: 206.0
            },
            {
                t: "zutto kimi dake datta\nずっと君(きみ)だけだった",
                tr: {
                    en: "It was always only you",
                    ch: "一直以来都只有你",
                    ko: "언제나 너뿐이었어"
                },
                d: 208.2
            },
            {
                t: "Kimi dake ga kimi datta\n君(きみ)だけが君(きみ)だった",
                tr: {
                    en: "You were the only one who was truly you",
                    ch: "只有你，始终是你",
                    ko: "너만이 너였어"
                },
                d: 211.1
            },
            {
                t: "Kuchi ga warui tokoro mo zenbu\n口(くち)が悪(わる)いところも全(ぜん)部(ぶ)",
                tr: {
                    en: "Even your sharp tongue, every part of you",
                    ch: "就连你说话刻薄的那一面，一切的一切",
                    ko: "말이 거친 모습까지 전부"
                },
                d: 214.0
            },
            {
                t: "Kimi dake ga suki datta\n君(きみ)だけが好(す)きだった",
                tr: {
                    en: "You were the only one I loved",
                    ch: "我喜欢的只有你",
                    ko: "너만을 좋아했어"
                },
                d: 219.9
            },
            {
                t: "Kimi dake ga suki deshita\n君(きみ)だけが好(す)きでした",
                tr: {
                    en: "You were the only one I ever loved",
                    ch: "我曾经喜欢的只有你",
                    ko: "너만을 좋아했습니다"
                },
                d: 222.8
            },
            {
                t: "Kimi dake ga kimi dakara\n君(きみ)だけが君(きみ)だから",
                tr: {
                    en: "Because you are simply you",
                    ch: "因为你就是你",
                    ko: "너는 너이기 때문에"
                },
                d: 225.6
            },
            {
                t: "Kimi dake ni kimi dake ni\n君(きみ)だけに 君(きみ)だけに",
                tr: {
                    en: "Only to you, only to you",
                    ch: "只对你，只对你",
                    ko: "오직 너에게, 너에게만"
                },
                d: 229.4
            },
            {
                t: "Sayonara wo yuu tame ni\nサヨナラを言(ゆ)うために",
                tr: {
                    en: "To say goodbye",
                    ch: "为了说出再见",
                    ko: "작별을 말하기 위해"
                },
                d: 236.7
            },
            {
                t: "Bokura wa deattanda\nぼくらは出会(であ)ったんだ",
                tr: {
                    en: "We met each other",
                    ch: "我们曾经相遇",
                    ko: "우리는 만났던 거야"
                },
                d: 243.2
            },
            {
                t: "Asa ga kite tai wo shimeru\n朝(あさ)が来(き)てタイを締(し)める",
                tr: {
                    en: "Morning comes, and I tie my necktie",
                    ch: "清晨到来，系上领带",
                    ko: "아침이 와서 넥타이를 매"
                },
                d: 248.3
            },
            {
                t: "Gyutto tsuyoku\nぎゅっと強(つよ)く",
                tr: {
                    en: "Tightly, with all my strength",
                    ch: "紧紧地，用尽全力",
                    ko: "꼭, 힘껏"
                },
                d: 255.1
            }
		]
	},
    lyric_bloody_f8: {
		message: "♪ MUSIC [ Aimer,澤野弘之 : Bloody F8 ]",
		style: LYRIC_DEFAULTS_EN,
		lines: [
			{
                t: "Behind your mask",
                tr: {
                    ja: "その仮面の裏側に",
                    ch: "在你的面具背后",
                    ko: "너의 가면 뒤에"
                },
                d: 30.1
            },
            {
                t: "You smile, smile me with",
                tr: {
                    ja: "君は笑う その笑顔で僕を包み込む",
                    ch: "你露出笑容，用那笑容面对我",
                    ko: "넌 웃어, 그 미소로 나를 감싸며"
                },
                d: 31.3
            },
            {
                t: "The greed and the frantic eyes",
                tr: {
                    ja: "欲望に満ちた、狂おしい眼差しで",
                    ch: "带着贪婪而狂乱的眼神",
                    ko: "탐욕과 광기에 찬 눈빛으로"
                },
                d: 33.4
            },
            {
                t: "I hate it, but I can't deny it",
                tr: {
                    ja: "嫌いなのに、それを否定できない",
                    ch: "我明明厌恶这一切，却无法否认",
                    ko: "싫어하면서도 부정할 수 없어"
                },
                d: 37.5
            },
            {
                t: "I don't wanna be like you",
                tr: {
                    ja: "君のようにはなりたくない",
                    ch: "我不想变成你那样",
                    ko: "너처럼 되고 싶지 않아"
                },
                d: 40.8
            },
            {
                t: "The feud between us escalates",
                tr: {
                    ja: "僕らの争いはますます激しくなる",
                    ch: "我们之间的争斗愈演愈烈",
                    ko: "우리 사이의 갈등은 점점 격해져"
                },
                d: 45.0
            },
            {
                t: "deeper into tons of tragic wages",
                tr: {
                    ja: "数々の悲劇と代償のさらに深みへ",
                    ch: "更深地陷入无数悲剧与沉重代价之中",
                    ko: "수많은 비극과 가혹한 대가의 더 깊은 곳으로"
                },
                d: 47.7
            },
            {
                t: "Can't stand it, but I never fight it",
                tr: {
                    ja: "耐えられない、それでも決して抗おうとはしない",
                    ch: "我无法忍受，却始终没有反抗",
                    ko: "견딜 수 없지만, 결코 맞서 싸우려 하지 않아"
                },
                d: 52.2
            },
            {
                t: "Though I haven't proofed enough",
                tr: {
                    ja: "まだ十分な確証はないけれど",
                    ch: "尽管我还没有足够的证据",
                    ko: "아직 충분히 증명하지 못했지만"
                },
                d: 55.7
            },
            {
                t: "Hypnotized by your charismata",
                tr: {
                    ja: "君のカリスマに魅了されて",
                    ch: "被你的魅力深深迷惑",
                    ko: "너의 카리스마에 홀려"
                },
                d: 59.1
            },
            {
                t: "None realized",
                tr: {
                    ja: "誰も気づいていなかった",
                    ch: "没有人察觉到",
                    ko: "아무도 깨닫지 못했어"
                },
                d: 62.6
            },
            {
                t: "you won't be true",
                tr: {
                    ja: "君が真実を語ることはない",
                    ch: "你终究不会坦诚相待",
                    ko: "넌 진실할 수 없다는 걸"
                },
                d: 64.1
            },
            {
                t: "But I know you are right",
                tr: {
                    ja: "それでも君が正しいと分かっている",
                    ch: "但我知道你是对的",
                    ko: "그래도 네가 옳다는 걸 알고 있어"
                },
                d: 66.5
            },
            {
                t: "if I were on your side, So confused...",
                tr: {
                    ja: "もし君の味方だったなら、何もかも分からなくなる……",
                    ch: "如果我站在你那一边，我便陷入了迷茫……",
                    ko: "내가 네 편이었다면, 너무나 혼란스러웠을 거야..."
                },
                d: 68.3
            },
            {
                t: "God, what a judgement!",
                tr: {
                    ja: "なんて残酷な裁きだ！",
                    ch: "天啊，这是何等残酷的审判！",
                    ko: "맙소사, 이 얼마나 가혹한 심판인가!"
                },
                d: 73.5
            },
            {
                t: "Is my punishment?",
                tr: {
                    ja: "これが僕への罰なのか？",
                    ch: "这就是对我的惩罚吗？",
                    ko: "이것이 나에게 내려진 벌인가?"
                },
                d: 75.2
            },
            {
                t: "Can't I escape from my sole bloody fate?",
                tr: {
                    ja: "この唯一の血塗られた運命から逃れられないのか？",
                    ch: "难道我无法摆脱这唯一而血腥的命运吗？",
                    ko: "이 유일하게 피로 얼룩진 운명에서 벗어날 수는 없는 걸까?"
                },
                d: 77.1
            },
            {
                t: "Where is my fragment?",
                tr: {
                    ja: "僕の欠片はどこにある？",
                    ch: "我的碎片究竟在哪里？",
                    ko: "내 조각은 어디에 있는 거지?"
                },
                d: 81.1
            },
            {
                t: "Lost is the moment",
                tr: {
                    ja: "あの瞬間は失われた",
                    ch: "那个瞬间已经消逝",
                    ko: "그 순간은 사라져 버렸어"
                },
                d: 82.9
            },
            {
                t: "Need to look back",
                tr: {
                    ja: "振り返らなければならない",
                    ch: "必须回头看看",
                    ko: "되돌아볼 필요가 있어"
                },
                d: 84.6
            },
            {
                t: "what we'd done with",
                tr: {
                    ja: "僕らが何をしてきたのか",
                    ch: "我们究竟做过些什么",
                    ko: "우리가 무엇을 해왔는지"
                },
                d: 86.1
            },
            {
                t: "They are still crying",
                tr: {
                    ja: "彼らは今もなお泣いている",
                    ch: "他们至今仍在哭泣",
                    ko: "그들은 아직도 울고 있어"
                },
                d: 87.6
            },
            {
                t: "Who can hold back this war of slaughter?",
                tr: {
                    ja: "誰がこの殺戮の戦争を食い止められるというのか？",
                    ch: "谁又能阻止这场血腥的屠杀之战？",
                    ko: "누가 이 살육의 전쟁을 막을 수 있겠어?"
                },
                d: 90.0
            },
            {
                t: "Ain't no one gotta refuse",
                tr: {
                    ja: "誰も拒む必要なんてない",
                    ch: "没有人需要拒绝",
                    ko: "누구도 거부할 필요는 없어"
                },
                d: 93.2
            },
            {
                t: "It doesn't really matter",
                tr: {
                    ja: "そんなことはどうでもいい",
                    ch: "其实那并不重要",
                    ko: "그런 건 별로 중요하지 않아"
                },
                d: 95.4
            },
            {
                t: "Betray myself to save",
                tr: {
                    ja: "救い出すために自分を裏切る",
                    ch: "为了拯救而背叛自己",
                    ko: "구하기 위해 나 자신을 배신해"
                },
                d: 97.4
            },
            {
                t: "The others' soul although",
                tr: {
                    ja: "他の者たちの魂であっても",
                    ch: "即使是为了其他人的灵魂",
                    ko: "비록 다른 이들의 영혼을 위해서라도"
                },
                d: 99.6
            },
            {
                t: "I wanna get out of here",
                tr: {
                    ja: "ここから抜け出したい",
                    ch: "我想逃离这里",
                    ko: "여기서 벗어나고 싶어"
                },
                d: 102.1
            },
            {
                t: "We will keep running",
                tr: {
                    ja: "僕らは走り続ける",
                    ch: "我们将继续奔跑",
                    ko: "우리는 계속 달려 나갈 거야"
                },
                d: 104.4
            },
            {
                t: "We will keep running",
                tr: {
                    ja: "僕らは走り続ける",
                    ch: "我们将继续奔跑",
                    ko: "우리는 계속 달려 나갈 거야"
                },
                d: 106.2
            },
            {
                t: "We will keep running to replay",
                tr: {
                    ja: "あの日々を取り戻すために走り続ける",
                    ch: "我们将继续奔跑，只为重现那段时光",
                    ko: "그날들을 되찾기 위해 계속 달려 나갈 거야"
                },
                d: 108.2
            },
            {
                t: "the One-way Freedom",
                tr: {
                    ja: "一方通行の自由へと",
                    ch: "奔向那条单行道上的自由",
                    ko: "일방통행의 자유를 향해"
                },
                d: 110.5
            },
            {
                t: "We will keep rolling",
                tr: {
                    ja: "僕らは転がり続ける",
                    ch: "我们将继续前进",
                    ko: "우리는 계속 나아갈 거야"
                },
                d: 111.9
            },
            {
                t: "We will keep rolling",
                tr: {
                    ja: "僕らは転がり続ける",
                    ch: "我们将继续前进",
                    ko: "우리는 계속 나아갈 거야"
                },
                d: 113.9
            },
            {
                t: "We will keep rolling to replay",
                tr: {
                    ja: "あの日々を繰り返すために進み続ける",
                    ch: "我们将继续前行，只为重现那段时光",
                    ko: "그날들을 다시 되풀이하기 위해 계속 나아갈 거야"
                },
                d: 115.9
            },
            {
                t: "the One-way Freedom",
                tr: {
                    ja: "一方通行の自由へと",
                    ch: "奔向那条单行道上的自由",
                    ko: "일방통행의 자유를 향해"
                },
                d: 117.6
            },
            {
                t: "",
                tr: {
                    ja: "",
                    ch: "",
                    ko: ""
                },
                d: 120.5
            },
            {
                t: "Behind your back",
                tr: {
                    ja: "君の背後で",
                    ch: "在你的背后",
                    ko: "너의 등 뒤에서"
                },
                d: 134.8
            },
            {
                t: "So dark, something dark has",
                tr: {
                    ja: "あまりにも暗く、何か黒いものが",
                    ch: "如此黑暗，某种黑暗的东西",
                    ko: "너무나 어두워, 무언가 어두운 것이"
                },
                d: 136.3
            },
            {
                t: "ruled your words and deeds",
                tr: {
                    ja: "君の言葉と行いを支配していた",
                    ch: "支配了你的言语与行动",
                    ko: "너의 말과 행동을 지배하고 있었어"
                },
                d: 138.6
            },
            {
                t: "I found it, but I couldn't prove it",
                tr: {
                    ja: "見つけたのに、証明することができなかった",
                    ch: "我明明找到了，却无法证明",
                    ko: "분명 찾아냈지만, 증명할 수 없었어"
                },
                d: 142.4
            },
            {
                t: "I don't wanna feel for you",
                tr: {
                    ja: "君に心を動かされたくない",
                    ch: "我不想再为你动心",
                    ko: "더는 너에게 마음을 주고 싶지 않아"
                },
                d: 145.9
            },
            {
                t: "We clearly missed out, Furthermore",
                tr: {
                    ja: "僕らは明らかに何かを見失い、そのうえ",
                    ch: "我们显然错过了什么，而且",
                    ko: "우리는 분명 무언가를 놓쳤고, 게다가"
                },
                d: 149.8
            },
            {
                t: "we'll repeat the same",
                tr: {
                    ja: "僕らはまた同じことを繰り返す",
                    ch: "我们还会重蹈覆辙",
                    ko: "우리는 똑같은 일을 되풀이하겠지"
                },
                d: 152.4
            },
            {
                t: "guilt with the sick creeds",
                tr: {
                    ja: "歪んだ信念とともに、同じ罪を",
                    ch: "带着病态的信条，再次背负同样的罪",
                    ko: "뒤틀린 신념과 함께 같은 죄를"
                },
                d: 154.1
            },
            {
                t: "Can't avoid it,",
                tr: {
                    ja: "避けることはできない",
                    ch: "无法逃避这一切",
                    ko: "피할 수는 없어"
                },
                d: 157.4
            },
            {
                t: "but I'll try to fix it",
                tr: {
                    ja: "それでも僕は正そうとする",
                    ch: "但我仍会努力挽回",
                    ko: "그래도 바로잡으려고 노력할 거야"
                },
                d: 159.0
            },
            {
                t: "And we've gotta turn the tide",
                tr: {
                    ja: "そして僕らは流れを変えなければならない",
                    ch: "而我们必须扭转局势",
                    ko: "그리고 우리는 흐름을 바꿔야 해"
                },
                d: 160.8
            },
            {
                t: "Hypnotized by your charismata",
                tr: {
                    ja: "君のカリスマに魅了されて",
                    ch: "被你的魅力深深迷惑",
                    ko: "너의 카리스마에 홀려"
                },
                d: 163.8
            },
            {
                t: "None realized,",
                tr: {
                    ja: "誰も気づいていなかった",
                    ch: "没有人察觉到",
                    ko: "아무도 깨닫지 못했어"
                },
                d: 167.7
            },
            {
                t: "you won't be true",
                tr: {
                    ja: "君が真実を語ることはない",
                    ch: "你终究不会坦诚相待",
                    ko: "넌 진실할 수 없다는 걸"
                },
                d: 169.0
            },
            {
                t: "But I know you are right",
                tr: {
                    ja: "それでも君が正しいと分かっている",
                    ch: "但我知道你是对的",
                    ko: "그래도 네가 옳다는 걸 알고 있어"
                },
                d: 171.4
            },
            {
                t: "if I were on your side, So confused...",
                tr: {
                    ja: "もし君の味方だったなら、何もかも分からなくなる……",
                    ch: "如果我站在你那一边，我便陷入了迷茫……",
                    ko: "내가 네 편이었다면, 너무나 혼란스러웠을 거야..."
                },
                d: 173.4
            },
            {
                t: "God, what a judgement!",
                tr: {
                    ja: "なんて残酷な裁きだ！",
                    ch: "天啊，这是何等残酷的审判！",
                    ko: "맙소사, 이 얼마나 가혹한 심판인가!"
                },
                d: 178.3
            },
            {
                t: "Is my punishment?",
                tr: {
                    ja: "これが僕への罰なのか？",
                    ch: "这就是对我的惩罚吗？",
                    ko: "이것이 나에게 내려진 벌인가?"
                },
                d: 180.3
            },
            {
                t: "Can't I escape from my sole bloody fate?",
                tr: {
                    ja: "この唯一の血塗られた運命から逃れられないのか？",
                    ch: "难道我无法摆脱这唯一而血腥的命运吗？",
                    ko: "이 유일하게 피로 얼룩진 운명에서 벗어날 수는 없는 걸까?"
                },
                d: 182.3
            },
            {
                t: "Where is my fragment?",
                tr: {
                    ja: "僕の欠片はどこにある？",
                    ch: "我的碎片究竟在哪里？",
                    ko: "내 조각은 어디에 있는 거지?"
                },
                d: 186.3
            },
            {
                t: "Lost is the moment",
                tr: {
                    ja: "あの瞬間は失われた",
                    ch: "那个瞬间已经消逝",
                    ko: "그 순간은 사라져 버렸어"
                },
                d: 187.7
            },
            {
                t: "Need to look back",
                tr: {
                    ja: "振り返らなければならない",
                    ch: "必须回头看看",
                    ko: "되돌아볼 필요가 있어"
                },
                d: 189.8
            },
            {
                t: "what we'd done with",
                tr: {
                    ja: "僕らが何をしてきたのか",
                    ch: "我们究竟做过些什么",
                    ko: "우리가 무엇을 해왔는지"
                },
                d: 191.3
            },
            {
                t: "They are still crying",
                tr: {
                    ja: "彼らは今もなお泣いている",
                    ch: "他们至今仍在哭泣",
                    ko: "그들은 아직도 울고 있어"
                },
                d: 192.8
            },
            {
                t: "Who can hold back this war of slaughter?",
                tr: {
                    ja: "誰がこの殺戮の戦争を食い止められるというのか？",
                    ch: "谁又能阻止这场血腥的屠杀之战？",
                    ko: "누가 이 살육의 전쟁을 막을 수 있겠어?"
                },
                d: 195.1
            },
            {
                t: "Ain't no one gotta refuse",
                tr: {
                    ja: "誰も拒む必要なんてない",
                    ch: "没有人需要拒绝",
                    ko: "누구도 거부할 필요는 없어"
                },
                d: 198.1
            },
            {
                t: "It doesn't really matter",
                tr: {
                    ja: "そんなことはどうでもいい",
                    ch: "其实那并不重要",
                    ko: "그런 건 별로 중요하지 않아"
                },
                d: 200.1
            },
            {
                t: "Betray myself to save",
                tr: {
                    ja: "救い出すために自分を裏切る",
                    ch: "为了拯救而背叛自己",
                    ko: "구하기 위해 나 자신을 배신해"
                },
                d: 202.3
            },
            {
                t: "The others' soul although",
                tr: {
                    ja: "他の者たちの魂であっても",
                    ch: "即使是为了其他人的灵魂",
                    ko: "비록 다른 이들의 영혼을 위해서라도"
                },
                d: 204.9
            },
            {
                t: "I wanna get out of here",
                tr: {
                    ja: "ここから抜け出したい",
                    ch: "我想逃离这里",
                    ko: "여기서 벗어나고 싶어"
                },
                d: 206.5
            },
            {
                t: "",
                tr: {
                    ja: "",
                    ch: "",
                    ko: ""
                },
                d: 210.5
            },
            {
                t: "No more pain remained to",
                tr: {
                    ja: "もう痛みは残っていない ただ",
                    ch: "再也没有痛苦残留，只剩下",
                    ko: "더는 고통이 남지 않았어, 이제"
                },
                d: 225.6
            },
            {
                t: "regret with the stains",
                tr: {
                    ja: "染みついた後悔だけが",
                    ch: "只剩下那些污痕般的悔恨",
                    ko: "얼룩처럼 남은 후회뿐이야"
                },
                d: 228.0
            },
            {
                t: "Wash all them off to forget",
                tr: {
                    ja: "忘れるためにすべて洗い流そう",
                    ch: "为了遗忘，将这一切彻底洗去",
                    ko: "잊기 위해 전부 씻어 내자"
                },
                d: 229.8
            },
            {
                t: "my damn conflicts with you",
                tr: {
                    ja: "君との忌まわしい葛藤を",
                    ch: "我与你之间那些该死的冲突",
                    ko: "너와 얽힌 지긋지긋한 갈등을"
                },
                d: 232.5
            },
            {
                t: "Don't let me be off my nuts",
                tr: {
                    ja: "僕を正気でいられなくさせないで",
                    ch: "别让我彻底失去理智",
                    ko: "내가 완전히 미쳐 버리게 두지 마"
                },
                d: 234.4
            },
            {
                t: "cause of your surrender",
                tr: {
                    ja: "君が降伏したせいで",
                    ch: "因为你的屈服",
                    ko: "네가 항복한 탓에"
                },
                d: 236.3
            },
            {
                t: "Why don't you sell me out?",
                tr: {
                    ja: "どうして僕を裏切らないんだ？",
                    ch: "你为什么不出卖我？",
                    ko: "왜 나를 배신하지 않는 거야?"
                },
                d: 238.1
            },
            {
                t: "Why don't you take it out?",
                tr: {
                    ja: "どうしてぶつけてこないんだ？",
                    ch: "你为什么不把它发泄出来？",
                    ko: "왜 속에 있는 걸 털어놓지 않는 거야?"
                },
                d: 239.8
            },
            {
                t: "Almost i lose what",
                tr: {
                    ja: "もう少しで失いかけたもの",
                    ch: "我几乎就要失去的东西",
                    ko: "하마터면 잃어버릴 뻔한 것"
                },
                d: 241.5
            },
            {
                t: "I'm living for",
                tr: {
                    ja: "それが僕の生きる理由",
                    ch: "那正是我活下去的意义",
                    ko: "그것이 내가 살아가는 이유야"
                },
                d: 243.3
            },
            {
                t: "Knock on the floor to spit out",
                tr: {
                    ja: "床を叩きつけ、吐き出すんだ",
                    ch: "敲打地面，将一切宣泄出来",
                    ko: "바닥을 내리치며 전부 토해 내"
                },
                d: 244.8
            },
            {
                t: "the anger from hatred",
                tr: {
                    ja: "憎しみから生まれた怒りを",
                    ch: "将源于仇恨的愤怒",
                    ko: "증오에서 비롯된 분노를"
                },
                d: 247.4
            },
            {
                t: "Don't let me be off my nuts",
                tr: {
                    ja: "僕を正気でいられなくさせないで",
                    ch: "别让我彻底失去理智",
                    ko: "내가 완전히 미쳐 버리게 두지 마"
                },
                d: 249.1
            },
            {
                t: "cause of your surrender",
                tr: {
                    ja: "君が降伏したせいで",
                    ch: "因为你的屈服",
                    ko: "네가 항복한 탓에"
                },
                d: 251.1
            },
            {
                t: "Why don't you sell me out?",
                tr: {
                    ja: "どうして僕を裏切らないんだ？",
                    ch: "你为什么不出卖我？",
                    ko: "왜 나를 배신하지 않는 거야?"
                },
                d: 252.9
            },
            {
                t: "Why don't you beat me?",
                tr: {
                    ja: "どうして僕を打ち負かさないんだ？",
                    ch: "你为什么不打败我？",
                    ko: "왜 나를 쓰러뜨리지 않는 거야?"
                },
                d: 254.8
            },
            {
                t: "We will keep running",
                tr: {
                    ja: "僕らは走り続ける",
                    ch: "我们将继续奔跑",
                    ko: "우리는 계속 달려 나갈 거야"
                },
                d: 256.4
            },
            {
                t: "We will keep running",
                tr: {
                    ja: "僕らは走り続ける",
                    ch: "我们将继续奔跑",
                    ko: "우리는 계속 달려 나갈 거야"
                },
                d: 258.4
            },
            {
                t: "We will keep running to replay",
                tr: {
                    ja: "あの日々を取り戻すために走り続ける",
                    ch: "我们将继续奔跑，只为重现那段时光",
                    ko: "그날들을 되찾기 위해 계속 달려 나갈 거야"
                },
                d: 260.2
            },
            {
                t: "the One-way Freedom",
                tr: {
                    ja: "一方通行の自由へと",
                    ch: "奔向那条单行道上的自由",
                    ko: "일방통행의 자유를 향해"
                },
                d: 261.9
            },
            {
                t: "We will keep rolling",
                tr: {
                    ja: "僕らは転がり続ける",
                    ch: "我们将继续前进",
                    ko: "우리는 계속 나아갈 거야"
                },
                d: 263.8
            },
            {
                t: "We will keep rolling",
                tr: {
                    ja: "僕らは転がり続ける",
                    ch: "我们将继续前进",
                    ko: "우리는 계속 나아갈 거야"
                },
                d: 265.8
            },
            {
                t: "We will keep rolling to replay",
                tr: {
                    ja: "あの日々を繰り返すために進み続ける",
                    ch: "我们将继续前行，只为重现那段时光",
                    ko: "그날들을 다시 되풀이하기 위해 계속 나아갈 거야"
                },
                d: 267.6
            },
            {
                t: "the One-way Freedom",
                tr: {
                    ja: "一方通行の自由へと",
                    ch: "奔向那条单行道上的自由",
                    ko: "일방통행의 자유를 향해"
                },
                d: 269.7
            }
		]
	},
    lyric_lilas: {
		message: "♪ MUSIC [ 澤野弘之,たかはしほのか : LilaS ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "mimi ni ochita\n耳(みみ)に落(お)ちた",
                tr: {
                    en: "It fell into my ears",
                    ch: "落入了我的耳中",
                    ko: "내 귓가에 내려앉았어"
                },
                d: 12.7
            },
            {
                t: "anata no hanashikata mune ni\nあなたの話(はな)し方(かた)胸(むね)に",
                tr: {
                    en: "The way you speak sinks into my heart",
                    ch: "你说话的方式，深深印在我心里",
                    ko: "네 말투가 내 가슴 깊이 스며들어"
                },
                d: 17.8
            },
            {
                t: "michi wo aruite kita\n道(みち)を歩(ある)いてきた",
                tr: {
                    en: "I've walked this road",
                    ch: "一路走过这条路",
                    ko: "이 길을 걸어왔어"
                },
                d: 24.9
            },
            {
                t: "tsunda hanataba kakaete\n摘(つ)んだ花束(はなたば)かかえて",
                tr: {
                    en: "Holding the bouquet of flowers I picked",
                    ch: "怀抱着亲手摘下的花束",
                    ko: "직접 꺾은 꽃다발을 품에 안고"
                },
                d: 29.7
            },
            {
                t: "ima aeta sora de\n今(いま) 会(あ)えた空(そら)で",
                tr: {
                    en: "Beneath the sky where we finally met",
                    ch: "在如今终于相遇的天空下",
                    ko: "우리가 마침내 만난 이 하늘 아래"
                },
                d: 38.8
            },
            {
                t: "kimi ga waratte ita\n君(きみ)が笑(わら)っていた",
                tr: {
                    en: "You were smiling",
                    ch: "你正露着笑容",
                    ko: "네가 웃고 있었어"
                },
                d: 44.9
            },
            {
                t: "mune ga sakebi dashitanda\n胸(むね)が叫(さけ)び出(だ)したんだ",
                tr: {
                    en: "My heart began to cry out",
                    ch: "我的心开始呐喊",
                    ko: "내 가슴이 외치기 시작했어"
                },
                d: 50.9
            },
            {
                t: "mabuta ga shimai konda\n瞼(まぶた)がしまいこんだ",
                tr: {
                    en: "My eyelids held it all inside",
                    ch: "眼睑将一切深藏起来",
                    ko: "눈꺼풀 속에 모든 걸 감춰 두었어"
                },
                d: 57.0
            },
            {
                t: "mimi fusaida\n耳(みみ)塞(ふさ)いだ",
                tr: {
                    en: "I covered my ears",
                    ch: "我捂住了耳朵",
                    ko: "귀를 막았어"
                },
                d: 64.8
            },
            {
                t: "hibi wo kae rareta kioku ni\n日々(ひび)を変(か)えられた記(き)憶(おく)に",
                tr: {
                    en: "In memories that changed my everyday life",
                    ch: "在那些改变了我日常生活的记忆里",
                    ko: "내 일상을 바꿔 놓은 기억 속에서"
                },
                d: 69.8
            },
            {
                t: "saita egao no shiwa\n咲(さ)いた笑(え)顔(がお)の皺(しわ)",
                tr: {
                    en: "The wrinkles of a blooming smile",
                    ch: "绽放笑容时浮现的皱纹",
                    ko: "활짝 핀 미소에 새겨진 주름"
                },
                d: 77.3
            },
            {
                t: "furueru ashi wo sasaeta\n震(ふる)える足(あし)を支(ささ)えた",
                tr: {
                    en: "I supported my trembling legs",
                    ch: "支撑着颤抖的双腿",
                    ko: "떨리는 두 다리를 지탱했어"
                },
                d: 82.0
            },
            {
                t: "ima aeta sora wa\n今(いま) 会(あ)えた空(そら)は",
                tr: {
                    en: "The sky where we finally met",
                    ch: "如今终于相遇的这片天空",
                    ko: "우리가 마침내 만난 이 하늘은"
                },
                d: 91.2
            },
            {
                t: "iki ga todoku kyori de\n息(いき)が届(とど)く距(きょ)離(り)で",
                tr: {
                    en: "Close enough to feel each other's breath",
                    ch: "近到能感受到彼此的呼吸",
                    ko: "서로의 숨결이 닿을 만큼 가까운 곳에서"
                },
                d: 97.2
            },
            {
                t: "mune ga sakebi dashitanda\n胸(むね)が叫(さけ)び出(だ)したんだ",
                tr: {
                    en: "My heart began to cry out",
                    ch: "我的心开始呐喊",
                    ko: "내 가슴이 외치기 시작했어"
                },
                d: 103.2
            },
            {
                t: "mabuta kara afureta\n瞼(まぶた)からあふれた",
                tr: {
                    en: "It overflowed from my eyes",
                    ch: "泪水从眼中满溢而出",
                    ko: "눈가에서 흘러넘쳤어"
                },
                d: 109.4
            },
            {
                t: "hakidasu ruuru wa kimi ga kimeta\n吐(は)き出(だ)すルールは君(きみ)が決(き)めた",
                tr: {
                    en: "You were the one who made the rules for what I could say",
                    ch: "那些该如何倾诉的规则，都是由你决定的",
                    ko: "무엇을 털어놓을지 그 규칙은 네가 정했어"
                },
                d: 116.9
            },
            {
                t: "hakidasu ruuru anata ga kimeta\n吐(は)き出(だ)すルールあなたが決(き)めた",
                tr: {
                    en: "You were the one who made the rules for what I could say",
                    ch: "那些该如何倾诉的规则，都是由你决定的",
                    ko: "무엇을 털어놓을지 그 규칙은 네가 정했어"
                },
                d: 123.1
            },
            {
                t: "sonna yuuki okurimonoda yo\nそんな勇(ゆう)気(き)贈(おく)り物(もの)だよ",
                tr: {
                    en: "That kind of courage is a gift",
                    ch: "那样的勇气就是一份礼物",
                    ko: "그런 용기는 하나의 선물이야"
                },
                d: 129.2
            },
            {
                t: "boku wa boku de aruite iku yo\n僕(ぼく)は僕(ぼく)で歩(ある)いて行(い)くよ",
                tr: {
                    en: "I'll keep walking my own path",
                    ch: "我会继续走自己的路",
                    ko: "나는 나만의 길을 걸어갈 거야"
                },
                d: 135.3
            },
            {
                t: "ima aeta sora de\n今(いま) 会(あ)えた空(そら)で",
                tr: {
                    en: "Beneath the sky where we finally met",
                    ch: "在如今终于相遇的天空下",
                    ko: "우리가 마침내 만난 이 하늘 아래"
                },
                d: 143.7
            },
            {
                t: "kimi ga waratte ita\n君(きみ)が笑(わら)っていた",
                tr: {
                    en: "You were smiling",
                    ch: "你正露着笑容",
                    ko: "네가 웃고 있었어"
                },
                d: 149.3
            },
            {
                t: "mune ga sakebi dashitanda\n胸(むね)が叫(さけ)び出(だ)したんだ",
                tr: {
                    en: "My heart began to cry out",
                    ch: "我的心开始呐喊",
                    ko: "내 가슴이 외치기 시작했어"
                },
                d: 155.5
            },
            {
                t: "mabuta kara afureta\n瞼(まぶた)からあふれた",
                tr: {
                    en: "It overflowed from my eyes",
                    ch: "泪水从眼中满溢而出",
                    ko: "눈가에서 흘러넘쳤어"
                },
                d: 161.8
            },
            {
                t: "ima aeta sora wa\n今(いま) 会(あ)えた空(そら)は",
                tr: {
                    en: "The sky where we finally met",
                    ch: "如今终于相遇的这片天空",
                    ko: "우리가 마침내 만난 이 하늘은"
                },
                d: 167.9
            },
            {
                t: "iki ga todoku kyori de\n息(いき)が届(とど)く距(きょ)離(り)で",
                tr: {
                    en: "Close enough to feel each other's breath",
                    ch: "近到能感受到彼此的呼吸",
                    ko: "서로의 숨결이 닿을 만큼 가까운 곳에서"
                },
                d: 174.0
            },
            {
                t: "kotoba sakebana katta\n言(こと)葉(ば)叫(さけ)ばなかった",
                tr: {
                    en: "I never cried out the words",
                    ch: "我没有把那些话喊出口",
                    ko: "그 말들을 소리 내어 외치지 않았어"
                },
                d: 180.1
            },
            {
                t: "me to me mitsume kaeshita\n目(め)と目(め)見(み)つめ返(かえ)した",
                tr: {
                    en: "We gazed back into each other's eyes",
                    ch: "我们彼此凝视着对方的双眼",
                    ko: "우리는 서로의 눈을 마주 바라봤어"
                },
                d: 186.3
            },
            {
                t: "hakidasu ruuru wa kimi ga kimeta\n吐(は)き出(だ)すルールは君(きみ)が決(き)めた",
                tr: {
                    en: "You were the one who made the rules for what I could say",
                    ch: "那些该如何倾诉的规则，都是由你决定的",
                    ko: "무엇을 털어놓을지 그 규칙은 네가 정했어"
                },
                d: 193.8
            },
            {
                t: "hakidasu ruuru anata ga kimeta\n吐(は)き出(だ)すルールあなたが決(き)めた",
                tr: {
                    en: "You were the one who made the rules for what I could say",
                    ch: "那些该如何倾诉的规则，都是由你决定的",
                    ko: "무엇을 털어놓을지 그 규칙은 네가 정했어"
                },
                d: 200.0
            },
            {
                t: "sonna yuuki okurimonoda yo\nそんな勇(ゆう)気(き)贈(おく)り物(もの)だよ",
                tr: {
                    en: "That kind of courage is a gift",
                    ch: "那样的勇气就是一份礼物",
                    ko: "그런 용기는 하나의 선물이야"
                },
                d: 206.1
            },
            {
                t: "boku wa boku de aruite kita yo\n僕(ぼく)は僕(ぼく)で歩(ある)いてきたよ",
                tr: {
                    en: "I've walked my own path",
                    ch: "我一直走着自己的路",
                    ko: "나는 나만의 길을 걸어왔어"
                },
                d: 212.1
            },
            {
                t: "saita ikita ashiato no ue\n咲(さ)いた生(い)きた足跡(あしあと)の上(うえ)",
                tr: {
                    en: "Upon the footsteps that bloomed with life",
                    ch: "走在绽放着生命的足迹之上",
                    ko: "생명이 피어난 발자취 위에서"
                },
                d: 218.3
            },
            {
                t: "saita iki wo yamenai basho de\n咲(さ)いた息(いき)をやめない場(ば)所(しょ)で",
                tr: {
                    en: "In a place where life keeps blooming and breathing",
                    ch: "在生命不断绽放、呼吸不息的地方",
                    ko: "생명이 피어나고 숨 쉬기를 멈추지 않는 곳에서"
                },
                d: 224.6
            },
            {
                t: "kakae kirenai hanataba wakete\n抱(かか)え切(き)れない花束(はなたば)分(わ)けて",
                tr: {
                    en: "Let's share this bouquet too big to hold",
                    ch: "把这束大到无法独自怀抱的花分给彼此",
                    ko: "혼자서는 다 안을 수 없는 꽃다발을 나눠 들고"
                },
                d: 230.7
            },
            {
                t: "futari uta wo tsuzukerunda ne\n二人(ふたり) 歌(うた)を続(つづ)けるんだね",
                tr: {
                    en: "The two of us will keep singing, won't we?",
                    ch: "我们两个人会继续唱下去，对吧？",
                    ko: "우리 둘은 계속 노래를 이어가는 거구나"
                },
                d: 236.8
            }
		]
	},
    lyric_kokoro_ari: {
		message: "♪ MUSIC [ 澤野弘之,沢城みゆき : 心の在り処 ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "kuzureochiteku minareta keshiki\n崩(くず)れ落(お)ちてく見慣(みな)れた景色(けしき)",
                tr: {
                    en: "The familiar scenery is crumbling away",
                    ch: "熟悉的景色正逐渐崩塌",
                    ko: "익숙했던 풍경이 무너져 내리고 있어"
                },
                d: 12.0
            },
            {
                t: "shiawase no imi kurushimi no iro\n幸(しあわ)せの意味(いみ) 苦(くる)しみの色(いろ)",
                tr: {
                    en: "The meaning of happiness, the color of suffering",
                    ch: "幸福的意义，痛苦的色彩",
                    ko: "행복의 의미, 고통의 빛깔"
                },
                d: 17.9
            },
            {
                t: "me ni utsuru mono ga subete da to\n目(め)に映(うつ)るものがすべてだと",
                tr: {
                    en: "Believing that everything I see is all there is",
                    ch: "曾以为眼中所见便是一切",
                    ko: "눈에 비치는 것이 전부라고 믿으며"
                },
                d: 23.8
            },
            {
                t: "utagau koto sura shirazu ni ita\n疑(うたが)うことすら知(し)らずにいた",
                tr: {
                    en: "I didn't even know how to doubt",
                    ch: "那时甚至不懂得怀疑",
                    ko: "의심하는 법조차 모르고 있었어"
                },
                d: 29.9
            },
            {
                t: "nanimo narenai aimai na watashi\n何(なん)にもなれない曖昧(あいまい)な私(わたし)",
                tr: {
                    en: "I'm uncertain, unable to become anything",
                    ch: "模糊不定、什么都无法成为的我",
                    ko: "아무것도 되지 못하는 불확실한 나"
                },
                d: 35.8
            },
            {
                t: "ai no katachi utsuro na jirenma\n愛(あい)のかたち 虚(うつ)ろなジレンマ",
                tr: {
                    en: "The shape of love, an empty dilemma",
                    ch: "爱的形态，空虚的两难困境",
                    ko: "사랑의 형태, 공허한 딜레마"
                },
                d: 41.9
            },
            {
                t: "kono mune no oku\nこの胸(むね)の奥(おく)",
                tr: {
                    en: "Deep within my heart",
                    ch: "在这颗心的深处",
                    ko: "이 가슴 깊은 곳에"
                },
                d: 48.0
            },
            {
                t: "fukaku ni kusubutta\n深(ふか)くに燻(くすぶ)った",
                tr: {
                    en: "Smoldering deep inside",
                    ch: "在深处悄然燃烧",
                    ko: "깊은 곳에서 꺼지지 않고 타올랐어"
                },
                d: 50.2
            },
            {
                t: "awai tomoshibi wa nani?\n淡(あわ)い燈(ともしび)は何(なに)？",
                tr: {
                    en: "What is that faint glimmer of light?",
                    ch: "那微弱的灯火究竟是什么？",
                    ko: "저 희미한 불빛은 대체 무엇일까?"
                },
                d: 54.0
            },
            {
                t: "What does shake my heart?",
                translationMode: "en",
                tr: {
                    ja: "私の心を揺さぶるものは何？",
                    ch: "究竟是什么在撼动我的心？",
                    ko: "대체 무엇이 내 마음을 뒤흔드는 걸까?"
                },
                d: 58.9
            },
            {
                t: "oboroge ni kasumu\n朧(おぼろ)げに霞(かす)む",
                tr: {
                    en: "Fading into a hazy blur",
                    ch: "朦胧地模糊起来",
                    ko: "희미하고 흐릿하게 번져 가"
                },
                d: 61.8
            },
            {
                t: "kokoro no rinkakusen wo\n心(こころ)の輪郭線(りんかくせん)を",
                tr: {
                    en: "The outline of my heart",
                    ch: "心灵的轮廓线",
                    ko: "마음의 윤곽선을"
                },
                d: 66.4
            },
            {
                t: "nazorenakute tsukamitakute\nなぞれなくて 掴(つか)みたくて",
                tr: {
                    en: "Unable to trace it, yet longing to grasp it",
                    ch: "无法描摹，却又渴望将其抓住",
                    ko: "따라 그릴 수 없지만 붙잡고 싶어서"
                },
                d: 70.9
            },
            {
                t: "sora wo tadayou\n宙(そら)を漂(ただよ)う",
                tr: {
                    en: "Drifting through the vastness",
                    ch: "漂浮在无垠的宇宙中",
                    ko: "드넓은 허공을 떠돌아"
                },
                d: 76.5
            },
            {
                t: "modokashii kanjou ga shimesu\nもどかしい感(かん)情(じょう)が示(しめ)す",
                tr: {
                    en: "What these frustrating emotions reveal",
                    ch: "这份令人焦躁的感情所揭示的",
                    ko: "답답한 감정이 가리키는 것은"
                },
                d: 78.4
            },
            {
                t: "watashi no arika\n私(わたし)の在(あ)り処(か)",
                tr: {
                    en: "Where I truly belong",
                    ch: "我真正的归宿",
                    ko: "내가 있어야 할 곳"
                },
                d: 81.4
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: ""
                },
                d: 85.4
            },
            {
                t: "soba ni inagara kizukenu morosa\n傍(そば)に居(い)ながら気(き)づけぬ脆(もろ)さ",
                tr: {
                    en: "The fragility I failed to notice, even while being by your side",
                    ch: "明明就在身边，却未曾察觉那份脆弱",
                    ko: "곁에 있으면서도 알아채지 못했던 나약함"
                },
                d: 89.7
            },
            {
                t: "ashimoto ni ochiru kasoi hikari\n足元(あしもと)に落(お)ちる か細(ぼそ)い光(ひかり)",
                tr: {
                    en: "A faint, fragile light falling at my feet",
                    ch: "洒落在脚边的微弱光芒",
                    ko: "발밑에 떨어지는 가냘픈 빛"
                },
                d: 95.8
            },
            {
                t: "te ni fureru koto ga kore hodo ni mo\n手(て)に触(ふ)れることがこれほどにも",
                tr: {
                    en: "That simply touching something could be this...",
                    ch: "仅仅是用手触碰，竟然也会如此……",
                    ko: "손으로 무언가를 만지는 일이 이토록이나..."
                },
                d: 102.0
            },
            {
                t: "sabishisa tomonau mono da nante\n寂(さび)しさ伴(ともな)うものだなんて",
                tr: {
                    en: "I never knew it would come with such loneliness",
                    ch: "从未想过这竟会伴随着如此孤独",
                    ko: "이토록 외로움이 따르는 일일 줄은 몰랐어"
                },
                d: 107.9
            },
            {
                t: "ukande wa kieru\n浮(う)かんでは消(き)える",
                tr: {
                    en: "Appearing, then fading away",
                    ch: "浮现之后又消失",
                    ko: "떠올랐다가 이내 사라져"
                },
                d: 113.9
            },
            {
                t: "fuan to iradachi\n不(ふ)安(あん)と苛(いら)立(だ)ち",
                tr: {
                    en: "Anxiety and frustration",
                    ch: "不安与烦躁",
                    ko: "불안과 초조함"
                },
                d: 116.0
            },
            {
                t: "sukuwareru you na\n救(すく)われるような",
                tr: {
                    en: "As if I could finally be saved",
                    ch: "仿佛终于能够得到救赎",
                    ko: "마치 구원받을 수 있을 것처럼"
                },
                d: 119.7
            },
            {
                t: "tashika na nukumori\n確(たし)かな温(ぬく)もり",
                tr: {
                    en: "A warmth I can truly feel",
                    ch: "真实而确切的温暖",
                    ko: "분명하게 느껴지는 온기"
                },
                d: 121.9
            },
            {
                t: "setsuna ni kawashita kotoba ga\n刹(せつ)那(な)に交(か)わした言(こと)葉(ば)が",
                tr: {
                    en: "The words we exchanged in that fleeting moment",
                    ch: "那一瞬间彼此交换的话语",
                    ko: "찰나에 서로 나누었던 말들이"
                },
                d: 125.7
            },
            {
                t: "tomosu matataki no naka de\n灯(とも)す瞬(またた)きの中(なか)で",
                tr: {
                    en: "Within the fleeting light that illuminates",
                    ch: "在那转瞬即逝的闪烁光芒中",
                    ko: "빛을 밝히는 찰나의 반짝임 속에서"
                },
                d: 130.2
            },
            {
                t: "What does shake my heart?",
                translationMode: "en",
                tr: {
                    ja: "私の心を揺さぶるものは何？",
                    ch: "究竟是什么在撼动我的心？",
                    ko: "대체 무엇이 내 마음을 뒤흔드는 걸까?"
                },
                d: 136.9
            },
            {
                t: "omoidori shinjitsu ni\n思(おも)い通(どお)り真実(しんじつ)に",
                tr: {
                    en: "Toward the truth, just as I envisioned",
                    ch: "朝着如我所愿的真实",
                    ko: "向着如我所想的真实"
                },
                d: 139.6
            },
            {
                t: "ikiru taikakusen wo\n生(い)きる対角線(たいかくせん)を",
                tr: {
                    en: "Along the diagonal line of life",
                    ch: "沿着生命的对角线",
                    ko: "沿着生命的对角线"
                },
                d: 144.7
            },
            {
                t: "tadorenakute egakitakute\n辿(たど)れなくて 描(えが)きたくて",
                tr: {
                    en: "Unable to follow the path, yet longing to draw it",
                    ch: "无法追寻，却又渴望亲手描绘",
                    ko: "따라갈 수 없지만 직접 그려 내고 싶어서"
                },
                d: 148.9
            },
            {
                t: "soko fukaku wo hau namanurui\n底深(そこふか)くを這(は)う生温(なまぬる)い",
                tr: {
                    en: "A lukewarm sensation crawling deep below",
                    ch: "在深处缓缓爬行的温吞之物",
                    ko: "깊은 밑바닥을 기어가는 미지근한 무언가"
                },
                d: 154.5
            },
            {
                t: "kanshou ni shizumu\n感(かん)傷(しょう)に沈(しず)む",
                tr: {
                    en: "Sinking into melancholy",
                    ch: "沉溺于感伤之中",
                    ko: "감상에 잠겨 가"
                },
                d: 157.5
            },
            {
                t: "watashi no arika\n私(わたし)の在(あ)り処(か)",
                tr: {
                    en: "Where I truly belong",
                    ch: "我真正的归宿",
                    ko: "내가 있어야 할 곳"
                },
                d: 159.5
            },
            {
                t: "tomadoi no hazama ni kibou wo idaite\n戸(と)惑(まど)いの狭(はざ)間(ま)に希(き)望(ぼう)を抱(いだ)いて",
                tr: {
                    en: "Holding on to hope amid uncertainty",
                    ch: "在迷茫的夹缝中怀抱希望",
                    ko: "망설임과 혼란 속에서도 희망을 품고"
                },
                d: 162.2
            },
            {
                t: "urei nurasu hitomi ni risou wo moyashite\n憂(うれ)い濡(ぬ)らす瞳(ひとみ)に理(り)想(そう)を燃(も)やして",
                tr: {
                    en: "Kindling ideals in eyes clouded by sorrow",
                    ch: "让理想在被忧伤浸湿的双眸中燃烧",
                    ko: "슬픔에 젖은 눈동자에 이상을 불태우며"
                },
                d: 168.3
            },
            {
                t: "hitosuji no yume ni asu wo tsunaide\n一条(ひとすじ)の夢(ゆめ)に明日(あす)を繋(つな)いで",
                tr: {
                    en: "Connecting tomorrow to a single thread of dreams",
                    ch: "将明天与那一线梦想紧紧相连",
                    ko: "한 줄기 꿈에 내일을 이어 붙이며"
                },
                d: 174.3
            },
            {
                t: "inochi kudakedo\n命(いのち) 砕(くだ)けど",
                tr: {
                    en: "Even if my life is shattered",
                    ch: "即使生命支离破碎",
                    ko: "목숨이 산산이 부서진다 해도"
                },
                d: 180.3
            },
            {
                t: "What does shake my heart?",
                translationMode: "en",
                tr: {
                    ja: "私の心を揺さぶるものは何？",
                    ch: "究竟是什么在撼动我的心？",
                    ko: "대체 무엇이 내 마음을 뒤흔드는 걸까?"
                },
                d: 184.9
            },
            {
                t: "oboroge ni kasumu\n朧(おぼろ)げに霞(かす)む",
                tr: {
                    en: "Fading into a hazy blur",
                    ch: "朦胧地模糊起来",
                    ko: "희미하고 흐릿하게 번져 가"
                },
                d: 187.9
            },
            {
                t: "kokoro no rinkakusen wo\n心(こころ)の輪郭線(りんかくせん)を",
                tr: {
                    en: "The outline of my heart",
                    ch: "心灵的轮廓线",
                    ko: "마음의 윤곽선을"
                },
                d: 192.2
            },
            {
                t: "nazorenakute tsukamitakute\nなぞれなくて 掴(つか)みたくて",
                tr: {
                    en: "Unable to trace it, yet longing to grasp it",
                    ch: "无法描摹，却又渴望将其抓住",
                    ko: "따라 그릴 수 없지만 붙잡고 싶어서"
                },
                d: 196.7
            },
            {
                t: "sora wo tadayou\n宙(そら)を漂(ただよ)う",
                tr: {
                    en: "Drifting through the vastness",
                    ch: "漂浮在无垠的宇宙中",
                    ko: "드넓은 허공을 떠돌아"
                },
                d: 202.3
            },
            {
                t: "modokashii kanjou ga shimesu\nもどかしい感(かん)情(じょう)が示(しめ)す",
                tr: {
                    en: "What these frustrating emotions reveal",
                    ch: "这份令人焦躁的感情所揭示的",
                    ko: "답답한 감정이 가리키는 것은"
                },
                d: 204.4
            },
            {
                t: "watashi no arika\n私(わたし)の在(あ)り処(か)",
                tr: {
                    en: "Where I truly belong",
                    ch: "我真正的归宿",
                    ko: "내가 있어야 할 곳"
                },
                d: 207.4
            },
            {
                t: "tomadoi no hazama ni kibou wo idaite\n戸(と)惑(まど)いの狭(はざ)間(ま)に希(き)望(ぼう)を抱(いだ)いて",
                tr: {
                    en: "Holding on to hope amid uncertainty",
                    ch: "在迷茫的夹缝中怀抱希望",
                    ko: "망설임과 혼란 속에서도 희망을 품고"
                },
                d: 209.9
            },
            {
                t: "urei nurasu hitomi ni risou wo moyashite\n憂(うれ)い濡(ぬ)らす瞳(ひとみ)に理(り)想(そう)を燃(も)やして",
                tr: {
                    en: "Kindling ideals in eyes clouded by sorrow",
                    ch: "让理想在被忧伤浸湿的双眸中燃烧",
                    ko: "슬픔에 젖은 눈동자에 이상을 불태우며"
                },
                d: 216.4
            },
            {
                t: "hitosuji no yume ni asu wo tsunaide\n一条(ひとすじ)の夢(ゆめ)に明日(あす)を繋(つな)いで",
                tr: {
                    en: "Connecting tomorrow to a single thread of dreams",
                    ch: "将明天与那一线梦想紧紧相连",
                    ko: "한 줄기 꿈에 내일을 이어 붙이며"
                },
                d: 222.1
            },
            {
                t: "inochi kudakedo hakanai kagero\n命(いのち) 砕(くだ)けど 儚(はかな)い陽炎(かげろう)",
                tr: {
                    en: "Even as life shatters, like a fleeting heat haze",
                    ch: "即使生命破碎，也如转瞬即逝的阳炎",
                    ko: "목숨이 부서진다 해도, 덧없이 일렁이는 아지랑이처럼"
                },
                d: 228.2
            }
		]
	},
    lyric_dacapo: {
		message: "♪ MUSIC [ 蔡近翰 Zoe (HOYO-MiX) : Da Capo ]",
		style: LYRIC_DEFAULTS_EN,
		lines: [
			{
                t: "When good old friends are going away",
                tr: {
                    ja: "懐かしい友が去っていくとき",
                    ch: "当昔日的好友即将离去",
                    ko: "오랜 친구들이 떠나갈 때"
                },
                d: 0.5
            },
            {
                t: "Will you wish them to remember your name?",
                tr: {
                    ja: "君の名前を覚えていてほしいと願うだろうか",
                    ch: "你是否希望他们记住你的名字？",
                    ko: "그들이 네 이름을 기억해 주길 바랄까?"
                },
                d: 6.1
            },
            {
                t: "When good old days are passing away",
                tr: {
                    ja: "懐かしい日々が過ぎ去っていくとき",
                    ch: "当美好的旧日时光渐渐逝去",
                    ko: "그리운 지난날들이 저물어 갈 때"
                },
                d: 13.2
            },
            {
                t: "Will you promise your heart remains the same?",
                tr: {
                    ja: "変わらぬ心でいると約束してくれるだろうか",
                    ch: "你是否愿意承诺，初心永不改变？",
                    ko: "변치 않는 마음으로 남겠다고 약속해 줄래?"
                },
                d: 19.1
            },
            {
                t: "Never can we suspend the time",
                tr: {
                    ja: "時を止めることなど決してできない",
                    ch: "我们终究无法让时间停下",
                    ko: "우리는 결코 시간을 멈출 수 없어"
                },
                d: 26.7
            },
            {
                t: "Having to leave the tracks behind",
                tr: {
                    ja: "歩んできた道を後にして",
                    ch: "不得不将走过的轨迹留在身后",
                    ko: "걸어온 발자취를 뒤로한 채"
                },
                d: 33.2
            },
            {
                t: "There is a longer way ahead",
                tr: {
                    ja: "この先にはまだ長い道のりがある",
                    ch: "前方还有漫长的道路",
                    ko: "앞으로도 갈 길은 아직 멀어"
                },
                d: 39.7
            },
            {
                t: "After all",
                tr: {
                    ja: "それでも",
                    ch: "毕竟",
                    ko: "어쨌든"
                },
                d: 47.5
            },
            {
                t: "There used to be a storyteller",
                tr: {
                    ja: "かつて物語を語る人がいた",
                    ch: "曾经有一位讲故事的人",
                    ko: "한때 이야기를 들려주던 사람이 있었지"
                },
                d: 53.9
            },
            {
                t: "Who always painted the sunshine and the rain",
                tr: {
                    ja: "いつも陽の光も雨も描いていた",
                    ch: "他总是描绘着阳光与雨水",
                    ko: "언제나 햇살과 비를 그려 내던 사람"
                },
                d: 59.5
            },
            {
                t: "One has to eventually grow up",
                tr: {
                    ja: "人はいつか大人にならなければならない",
                    ch: "人终究要长大",
                    ko: "사람은 언젠가 어른이 되어야 하니까"
                },
                d: 66.8
            },
            {
                t: "Spending a lifetime to taste the love and pain",
                tr: {
                    ja: "一生をかけて愛と痛みを知っていく",
                    ch: "用一生去体会爱与痛苦",
                    ko: "평생을 바쳐 사랑과 아픔을 알아 가며"
                },
                d: 72.6
            },
            {
                t: "Never can we suspend the time",
                tr: {
                    ja: "時を止めることなど決してできない",
                    ch: "我们终究无法让时间停下",
                    ko: "우리는 결코 시간을 멈출 수 없어"
                },
                d: 80.2
            },
            {
                t: "Having to leave the tracks behind",
                tr: {
                    ja: "歩んできた道を後にして",
                    ch: "不得不将走过的轨迹留在身后",
                    ko: "걸어온 발자취를 뒤로한 채"
                },
                d: 86.6
            },
            {
                t: "There is a longer way ahead",
                tr: {
                    ja: "この先にはまだ長い道のりがある",
                    ch: "前方还有漫长的道路",
                    ko: "앞으로도 갈 길은 아직 멀어"
                },
                d: 93.2
            },
            {
                t: "After all",
                tr: {
                    ja: "それでも",
                    ch: "毕竟",
                    ko: "어쨌든"
                },
                d: 101.1
            },
            {
                t: "If it's too hard to say goodbye",
                tr: {
                    ja: "さよならを告げるのがあまりにも辛いなら",
                    ch: "如果告别实在太过艰难",
                    ko: "작별 인사를 건네기가 너무 힘들다면"
                },
                d: 106.2
            },
            {
                t: "Give us a try to sing a rhyme",
                tr: {
                    ja: "僕たちと一緒に歌ってみよう",
                    ch: "不妨试着和我们一起唱首歌",
                    ko: "우리와 함께 노래를 불러 봐"
                },
                d: 112.7
            },
            {
                t: "May you, the beauty of this world always shine",
                tr: {
                    ja: "この世界の美しい君が、いつまでも輝き続けますように",
                    ch: "愿身为这世间美好的你，永远闪耀光芒",
                    ko: "이 세상의 아름다운 너가 언제까지나 빛나기를"
                },
                d: 119.2
            }
		]
	},
    lyric_burn: {
		message: "♪ MUSIC [ NceS : Burn ]",
		style: LYRIC_DEFAULTS_EN,
		lines: [
			{
                t: "Living in a crowded dream",
                tr: {
                    ja: "雑踏のような夢の中で生きている",
                    ch: "活在纷乱拥挤的梦境中",
                    ko: "복잡하게 뒤엉킨 꿈속에서 살아가며"
                },
                d: 0.2
            },
            {
                t: "Searching for the quiet that you need to breathe",
                tr: {
                    ja: "息をするために必要な静けさを探している",
                    ch: "寻找着那份让自己得以喘息的宁静",
                    ko: "숨 쉴 수 있게 해 줄 고요함을 찾아 헤매고"
                },
                d: 2.4
            },
            {
                t: "Gave up on your sanity to hide behind your shadow",
                tr: {
                    ja: "自分の影に隠れるために正気さえ手放した",
                    ch: "为了躲在自己的阴影之后，连理智都舍弃了",
                    ko: "자신의 그림자 뒤에 숨으려 이성마저 내던졌어"
                },
                d: 5.7
            },
            {
                t: "While you tried to take the sun down",
                tr: {
                    ja: "太陽を沈めようとしながら",
                    ch: "当你试图让太阳也沉入黑暗",
                    ko: "태양마저 가라앉히려 하면서"
                },
                d: 10.3
            },
            {
                t: "Hearts will never change to gold",
                tr: {
                    ja: "心は決して黄金には変わらない",
                    ch: "人心终究不会化作黄金",
                    ko: "마음은 결코 황금으로 변하지 않아"
                },
                d: 13.2
            },
            {
                t: "Out there thinking that you're in the world alone",
                tr: {
                    ja: "世界に一人きりだと思いながら、外の世界をさまよっている",
                    ch: "置身于外面的世界，却以为自己孤身一人",
                    ko: "세상에 홀로 남겨졌다고 생각하며 세상을 떠돌고"
                },
                d: 15.4
            },
            {
                t: "No one ever told you that you'll have to fight for something",
                tr: {
                    ja: "何かを守るためには戦わなければならないと、誰も教えてくれなかった",
                    ch: "从来没有人告诉过你，为了某些东西必须奋力抗争",
                    ko: "무언가를 위해서는 싸워야 한다는 걸 아무도 알려 주지 않았지"
                },
                d: 18.8
            },
            {
                t: "Or you'll never learn to balance",
                tr: {
                    ja: "そうしなければ、決してバランスの取り方を学べない",
                    ch: "否则你永远也学不会如何取得平衡",
                    ko: "그렇지 않으면 균형 잡는 법을 영영 배우지 못할 테니까"
                },
                d: 23.2
            },
            {
                t: "It’s too cold",
                tr: {
                    ja: "あまりにも冷たすぎる",
                    ch: "这里太过冰冷",
                    ko: "너무나도 차가워"
                },
                d: 26.9
            },
            {
                t: "Standing in the middle of the downfall",
                tr: {
                    ja: "崩壊の真っ只中に立ち尽くして",
                    ch: "伫立在这场崩塌的风暴中心",
                    ko: "무너져 내리는 한가운데 홀로 서서"
                },
                d: 28.6
            },
            {
                t: "Looking the mirror cuz it’s only you",
                tr: {
                    ja: "鏡を見つめる、そこにいるのは自分だけだから",
                    ch: "凝视着镜子，因为镜中只有你自己",
                    ko: "거울을 들여다봐, 그곳엔 너 자신뿐이니까"
                },
                d: 31.9
            },
            {
                t: "It’s too cold",
                tr: {
                    ja: "あまりにも冷たすぎる",
                    ch: "这里太过冰冷",
                    ko: "너무나도 차가워"
                },
                d: 39.7
            },
            {
                t: "Standing in the middle of the downfall",
                tr: {
                    ja: "崩壊の真っ只中に立ち尽くして",
                    ch: "伫立在这场崩塌的风暴中心",
                    ko: "무너져 내리는 한가운데 홀로 서서"
                },
                d: 41.6
            },
            {
                t: "Looking the mirror cuz it’s only you",
                tr: {
                    ja: "鏡を見つめる、そこにいるのは自分だけだから",
                    ch: "凝视着镜子，因为镜中只有你自己",
                    ko: "거울을 들여다봐, 그곳엔 너 자신뿐이니까"
                },
                d: 44.8
            },
            {
                t: "When you crash and burn",
                tr: {
                    ja: "打ち砕かれ、燃え尽きるとき",
                    ch: "当你彻底崩溃、燃烧殆尽之时",
                    ko: "산산이 부서지고 불타 사라질 때"
                },
                d: 49.2
            },
            {
                t: "That you have to lose",
                tr: {
                    ja: "失わなければならないものがあると",
                    ch: "你终究有必须失去的东西",
                    ko: "너에게도 잃어야만 하는 것이 있다는 걸"
                },
                d: 67.6
            },
            {
                t: "When you crash and burn",
                tr: {
                    ja: "打ち砕かれ、燃え尽きるとき",
                    ch: "当你彻底崩溃、燃烧殆尽之时",
                    ko: "산산이 부서지고 불타 사라질 때"
                },
                d: 75.2
            }
		]
	},
    lyric_kai: {
		message: "♪ MUSIC [ Essbee : 悔_ ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "nakushite karamete\n失(な)くして 絡(から)めて",
                tr: {
                    en: "Losing things, becoming entangled",
                    ch: "失去一切，彼此纠缠",
                    ko: "잃어버리고, 서로 얽혀 가"
                },
                d: 2.4
            },
            {
                t: "mazariai nagareru\n混(ま)ざりあい 流(なが)れる",
                tr: {
                    en: "Blending together, flowing away",
                    ch: "彼此交融，缓缓流逝",
                    ko: "서로 뒤섞여 흘러가"
                },
                d: 7.4
            },
            {
                t: "namida no imi mo shirazu\n涙(なみだ)の意味(いみ)も知(し)らず",
                tr: {
                    en: "Not even knowing what these tears mean",
                    ch: "甚至不明白眼泪意味着什么",
                    ko: "눈물이 무슨 의미인지조차 모른 채"
                },
                d: 11.4
            },
            {
                t: "imada nigirishimeteru\nいまだ握(にぎ)りしめてる",
                tr: {
                    en: "Still holding on tightly",
                    ch: "至今仍紧紧握在手中",
                    ko: "아직도 굳게 움켜쥐고 있어"
                },
                d: 17.4
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: ""
                },
                d: 23.8
            },
            {
                t: "hanareta mono wa kizamare\n離(はな)れたものは刻(きざ)まれ",
                tr: {
                    en: "What has drifted apart is etched into memory",
                    ch: "那些已经分离的事物，都被深深铭刻",
                    ko: "멀어진 것들은 마음속에 새겨지고"
                },
                d: 64.8
            },
            {
                t: "mousou wa itsuka owaru\n妄想(もうそう)はいつか終(お)わる",
                tr: {
                    en: "These delusions will someday come to an end",
                    ch: "这些幻想终有一天会结束",
                    ko: "망상도 언젠가는 끝나겠지"
                },
                d: 69.3
            },
            {
                t: "kako sura nakatta yume wo\n過去(かこ)すらなれなかった夢(ゆめ)を",
                tr: {
                    en: "A dream that never even became a memory of the past",
                    ch: "那场甚至未曾成为过去的梦",
                    ko: "과거의 한 조각조차 되지 못한 꿈을"
                },
                d: 74.1
            },
            {
                t: "mienai furi shite hakidashita mirai\n見(み)ないふりして吐(は)き出(だ)した未(み)来(らい)",
                tr: {
                    en: "The future I cast out, pretending not to see",
                    ch: "假装视而不见，最终吐露出的未来",
                    ko: "못 본 척하며 내뱉어 버린 미래"
                },
                d: 78.2
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: ""
                },
                d: 86.2
            },
            {
                t: "utsukushiku toumei na ao wa\n美(うつく)しく透明(とうめい)なアオは",
                tr: {
                    en: "That beautiful, translucent blue",
                    ch: "那美丽而澄澈的蓝色",
                    ko: "아름답고 투명한 푸름은"
                },
                d: 94.7
            },
            {
                t: "mienaku nattemo kagayaku\n見(み)えなくなっても輝(かがや)く",
                tr: {
                    en: "It continues to shine, even when it can no longer be seen",
                    ch: "即使再也无法看见，也依然闪耀",
                    ko: "더는 보이지 않게 되어도 여전히 빛나"
                },
                d: 99.3
            },
            {
                t: "mujou na senritsu sore wa erabareta\n無(む)情(じょう)な旋律(せんりつ)それは選(えら)ばれた",
                tr: {
                    en: "That merciless melody was chosen",
                    ch: "那无情的旋律，是被选中的",
                    ko: "그 무정한 선율은 선택받은 것이었어"
                },
                d: 103.2
            },
            {
                t: "tatta hitotsu itsuwari no michi nari\nたった一(ひと)つ偽(いつわ)りの道(みち)なり",
                tr: {
                    en: "There is only one path, a path of falsehood",
                    ch: "唯有一条道路，那便是一条虚假的路",
                    ko: "오직 하나뿐인 길, 그것은 거짓된 길이었어"
                },
                d: 109.3
            }
		]
	},
    lyric_melt: {
		message: "♪ MUSIC [ SennaRin : melt(short ver) ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "yasashisa wo osoreteru\n優(やさ)しさを恐(おそ)れてる",
                tr: {
                    en: "I'm afraid of kindness",
                    ch: "我害怕着温柔",
                    ko: "나는 다정함이 두려워"
                },
                d: 12.4
            },
            {
                t: "utsukushii sekai janai to\n美(うつく)しい世(せ)界(かい)じゃないと",
                tr: {
                    en: "If this isn't a beautiful world",
                    ch: "如果这不是一个美丽的世界",
                    ko: "아름다운 세상이 아니라면"
                },
                d: 19.2
            },
            {
                t: "yugami wo nazotte itemo\n歪(ゆが)みをなぞっていても",
                tr: {
                    en: "Even as I trace the distortions",
                    ch: "即使不断描摹着那些扭曲",
                    ko: "뒤틀린 흔적을 계속 따라가더라도"
                },
                d: 25.9
            },
            {
                t: "kono koe wo gomakase wa shinai\nこの声(こえ)を誤魔化(ごまか)せはしない",
                tr: {
                    en: "I can no longer deceive myself about this voice",
                    ch: "我无法再欺骗自己，掩盖这份心声",
                    ko: "이 목소리만큼은 더 이상 외면할 수 없어"
                },
                d: 30.3
            },
            {
                t: "yasashisa no naka ni aru\n優(やさ)しさの中(なか)にある",
                tr: {
                    en: "It lies within kindness",
                    ch: "它存在于温柔之中",
                    ko: "그것은 다정함 속에 있어"
                },
                d: 39.1
            },
            {
                t: "yowasa ni ikasareteta\n弱(よわ)さに生(い)かされてた",
                tr: {
                    en: "My weakness was what kept me alive",
                    ch: "是这份软弱让我得以活下去",
                    ko: "나의 나약함이 오히려 나를 살아가게 했어"
                },
                d: 45.8
            },
            {
                t: "ima nara nani mo itowazu ni\n今(いま)なら 何(なに)も厭(いと)わずに",
                tr: {
                    en: "Now, without shying away from anything",
                    ch: "如今，我已无所畏惧",
                    ko: "이제라면 무엇도 두려워하지 않고"
                },
                d: 51.7
            },
            {
                t: "yukeru kara omoi doori no kidou wo\n行(い)けるから 思(おも)い通(どお)りの軌(き)道(どう)を",
                tr: {
                    en: "I can move forward along the path I envision",
                    ch: "因为我能够沿着自己所期望的轨迹前行",
                    ko: "내가 바라는 궤도를 따라 나아갈 수 있으니까"
                },
                d: 57.5
            },
            {
                t: "yozora no tsumetai hoshi yo\n夜(よ)空(ぞら)の冷(つめ)たい星(ほし)よ",
                tr: {
                    en: "Oh, cold stars in the night sky",
                    ch: "啊，夜空中冰冷的星辰",
                    ko: "오, 밤하늘의 차가운 별들이여"
                },
                d: 64.8
            },
            {
                t: "kono itami tachi wo terashi idaite\nこの痛(いた)みたちを照(て)らし抱(だ)いて",
                tr: {
                    en: "Shine upon these pains and embrace them",
                    ch: "照亮并拥抱这些伤痛",
                    ko: "이 아픔들을 비추고 끌어안아 줘"
                },
                d: 71.5
            },
            {
                t: "tomedo naku afureru kanashisa mo\n止(と)め処(ど)なく溢(あふ)れる悲(かな)しさも",
                tr: {
                    en: "Even the sorrow that overflows without end",
                    ch: "就连那无止境满溢而出的悲伤",
                    ko: "끝없이 흘러넘치는 슬픔마저도"
                },
                d: 78.1
            },
            {
                t: "katachi wo kae kagayaite iku darou\n形(かたち)を変(か)え輝(かがや)いていくだろう",
                tr: {
                    en: "Will change its form and continue to shine",
                    ch: "也会改变形态，继续绽放光芒吧",
                    ko: "모습을 바꾸어 계속 빛나게 되겠지"
                },
                d: 85.8
            },
            {
                t: "You're the only one, I descry",
                translationMode: "en",
                tr: {
                    ja: "You're the only one I can see",
                    ch: "你是我眼中唯一的存在",
                    ko: "내 눈에 비치는 건 오직 너뿐이야"
                },
                d: 91.0
            },
            {
                t: "We've only just begun to stand by",
                translationMode: "en",
                tr: {
                    ja: "We've only just begun to stand by your side",
                    ch: "我们才刚刚开始陪伴在你身旁",
                    ko: "우리는 이제 막 네 곁에 서기 시작했어"
                },
                d: 97.7
            },
            {
                t: "You're the only one, I descry",
                translationMode: "en",
                tr: {
                    ja: "You're the only one I can see",
                    ch: "你是我眼中唯一的存在",
                    ko: "내 눈에 비치는 건 오직 너뿐이야"
                },
                d: 104.4
            },
            {
                t: "We've only just begun to stand by",
                translationMode: "en",
                tr: {
                    ja: "We've only just begun to stand by your side",
                    ch: "我们才刚刚开始陪伴在你身旁",
                    ko: "우리는 이제 막 네 곁에 서기 시작했어"
                },
                d: 110.8
            }
		]
	},
    lyric_scapegoat: {
		message: "♪ MUSIC [ 澤野弘之 : scaPEGoat(TV Size) ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "najimeta shiro tori kago sumi\n馴染(なじ)めた白(しろ) 鳥(とり)かご隅(すみ)",
                tr: {
                    en: "The white I've grown accustomed to, in the corner of a birdcage",
                    ch: "早已习惯的白色，停留在鸟笼的一角",
                    ko: "익숙해진 하얀색, 새장 한구석에"
                },
                d: 9.8
            },
            {
                t: "kodou eta tsubomi mo\n鼓動(こどう)得(え)たツボミも",
                tr: {
                    en: "Even the buds that have gained a heartbeat",
                    ch: "就连获得心跳的花蕾也",
                    ko: "심장 박동을 얻은 꽃봉오리조차"
                },
                d: 17.1
            },
            {
                t: "okizari koe\n置(お)き去(ざ)り声(ごえ)",
                tr: {
                    en: "A voice left behind",
                    ch: "被遗留下来的声音",
                    ko: "뒤에 남겨진 목소리"
                },
                d: 22.3
            },
            {
                t: "kurameta kioku no kage\n眩(くら)めた記(き)憶(おく)の影(かげ)",
                tr: {
                    en: "The shadow of memories that blurred my vision",
                    ch: "那令我目眩的记忆之影",
                    ko: "눈앞을 흐리게 한 기억의 그림자"
                },
                d: 26.8
            },
            {
                t: "I need your blood",
                translationMode: "en",
                tr: {
                    ja: "あなたの血が必要だ",
                    ch: "我需要你的血",
                    ko: "네 피가 필요해"
                },
                d: 32.9
            },
            {
                t: "You read love tonaeru\nYou read love 唱(とな)える",
                tr: {
                    en: "You read love aloud",
                    ch: "你高声吟唱着爱",
                    ko: "너는 사랑을 소리 내어 읊조려"
                },
                d: 36.1
            },
            {
                t: "agaku red light\n足掻(あが)く red light",
                tr: {
                    en: "Struggling beneath the red light",
                    ch: "在红色灯光下挣扎",
                    ko: "붉은 빛 아래 발버둥 쳐"
                },
                d: 38.8
            },
            {
                t: "kagiwaketa oto to\n嗅(か)ぎ分(わ)けた音(おと)と",
                tr: {
                    en: "The sounds I learned to distinguish by instinct, and...",
                    ch: "以及凭直觉辨别出的声音",
                    ko: "본능적으로 가려낸 소리와"
                },
                d: 45.3
            },
            {
                t: "kojiaketa Reason ga\nこじ開(あ)けたReasonが",
                tr: {
                    en: "The Reason that forced its way open",
                    ch: "那被强行撬开的理由",
                    ko: "억지로 열어젖힌 Reason이"
                },
                d: 48.3
            },
            {
                t: "tada heikou ni narabu\nただ平行(へいこう)に並(なら)ぶ",
                tr: {
                    en: "They simply line up in parallel",
                    ch: "只是平行地排列着",
                    ko: "그저 평행하게 늘어서 있어"
                },
                d: 51.4
            },
            {
                t: "Come on break it down for me!",
                translationMode: "en",
                tr: {
                    ja: "さあ、私のために詳しく説明して！",
                    ch: "来吧，为我彻底剖析这一切！",
                    ko: "자, 내게 전부 파헤쳐 보여 줘!"
                },
                d: 56.3
            },
            {
                t: "A river will flow",
                translationMode: "en",
                tr: {
                    ja: "川は流れていく",
                    ch: "河流终将奔涌",
                    ko: "강물은 흘러갈 거야"
                },
                d: 60.2
            },
            {
                t: "key ga nai 'hoshii' demo\nKeyがない「欲(ほ)しい」でも",
                tr: {
                    en: "Even the desire that has no key",
                    ch: "即使是没有钥匙的「渴望」",
                    ko: "열쇠조차 없는 '원한다'는 마음이라도"
                },
                d: 62.4
            },
            {
                t: "rigai naru suzu\n利害(りがい)鳴(な)る鈴(すず)",
                tr: {
                    en: "A bell that rings with conflicting interests",
                    ch: "因利害关系而响起的铃声",
                    ko: "이해관계 속에서 울리는 방울"
                },
                d: 66.4
            },
            {
                t: "zange sae kawaita yonbyoushi ga\n懺(ざん)悔(げ)さえ乾(かわ)いた4拍(びょう)子(し)が",
                tr: {
                    en: "Even the four-beat rhythm, where even remorse has dried up",
                    ch: "连忏悔都已干涸的四拍节奏",
                    ko: "참회마저 메말라 버린 네 박자의 리듬이"
                },
                d: 68.7
            },
            {
                t: "kanadeta ito wo tadoru\n奏(かな)でた意図(いと)を辿(たど)る",
                tr: {
                    en: "Tracing the intentions woven into the melody",
                    ch: "追寻那演奏出的意图",
                    ko: "연주해 낸 의도를 더듬어 따라가"
                },
                d: 74.9
            },
            {
                t: "komorebi no aka ga sawagu\n木漏(こも)れ日(び)の赤(あか)が騒(さわ)ぐ",
                tr: {
                    en: "The red of sunlight filtering through the leaves stirs",
                    ch: "透过枝叶的阳光之红开始躁动",
                    ko: "나뭇잎 사이로 스며든 햇살의 붉은빛이 요동쳐"
                },
                d: 78.8
            }
		]
	},
    lyric_everlasting: {
		message: "♪ MUSIC [ EGOIST : The Everlasting Guilty Crown ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "sekai wa owari wo tsugeyou to shiteru\n世(せ)界(かい)は終(お)わりを告(つ)げようとしてる",
                tr: {
                    en: "The world is trying to announce its end",
                    ch: "世界正试图宣告它的终结",
                    ko: "세상은 종말을 고하려 하고 있어"
                },
                d: 6.9
            },
            {
                t: "dare ni mo mou tomerare wa shinai\n誰(だれ)にももう止(と)められはしない",
                tr: {
                    en: "No one can stop it anymore",
                    ch: "已经没有任何人能够阻止这一切",
                    ko: "이제 누구도 막을 수 없어"
                },
                d: 18.3
            },
            {
                t: "hajimaru\n始(はじ)まる",
                tr: {
                    en: "It begins",
                    ch: "开始了",
                    ko: "시작돼"
                },
                d: 27.6
            },
            {
                t: "houkai no shinfonii ga narihibiite\n崩壊(ほうかい)の交響曲(シンフォニー)が鳴(な)り響(ひび)いて",
                tr: {
                    en: "The symphony of destruction resounds",
                    ch: "毁灭的交响曲响彻四方",
                    ko: "붕괴의 교향곡이 울려 퍼지고"
                },
                d: 29.4
            },
            {
                t: "furu ame wa maru de namida no neiro\n降(ふ)る雨(あめ)はまるで涙(なみだ)の音(ね)色(いろ)",
                tr: {
                    en: "The falling rain sounds just like the melody of tears",
                    ch: "落下的雨滴宛如泪水的旋律",
                    ko: "내리는 비는 마치 눈물의 선율 같아"
                },
                d: 40.4
            },
            {
                t: "oshiete\n教(おし)えて",
                tr: {
                    en: "Tell me",
                    ch: "告诉我",
                    ko: "가르쳐 줘"
                },
                d: 49.7
            },
            {
                t: "shihai shi shihai sare hitotachi wa\n支(し)配(はい)し支(し)配(はい)され人達(ひとたち)は",
                tr: {
                    en: "People who dominate and are dominated",
                    ch: "那些支配他人又被他人支配的人们",
                    ko: "지배하고 지배당하는 사람들은"
                },
                d: 51.2
            },
            {
                t: "itsuka sono kokoro ni nikushimi wo\nいつかその心(こころ)に憎(にく)しみを",
                tr: {
                    en: "Someday, hatred will fill their hearts",
                    ch: "终有一天，憎恨会充斥他们的内心",
                    ko: "언젠가 그 마음에 증오를 품고"
                },
                d: 56.7
            },
            {
                t: "soshite aisuru koto wo omoidasezu\nそして愛(あい)することを思(おも)い出(だ)せず",
                tr: {
                    en: "And they can no longer remember how to love",
                    ch: "于是再也无法回想起如何去爱",
                    ko: "그리고 사랑하는 법을 떠올리지 못한 채"
                },
                d: 62.4
            },
            {
                t: "arasou no\n争(あらそ)うの",
                tr: {
                    en: "They fight",
                    ch: "彼此争斗",
                    ko: "서로 다투는 거야"
                },
                d: 67.7
            },
            {
                t: "kono uta ga kikoeteru\nこの歌(うた)が聴(き)こえてる",
                tr: {
                    en: "Can you hear this song?",
                    ch: "你能听见这首歌吗？",
                    ko: "이 노래가 들리고 있어"
                },
                d: 72.2
            },
            {
                t: "inochi aru subete no mono yo\n生命(いのち)ある全(すべ)ての者(もの)よ",
                tr: {
                    en: "O all living beings",
                    ch: "啊，所有拥有生命的存在",
                    ko: "생명을 가진 모든 이들이여"
                },
                d: 76.2
            },
            {
                t: "shinjitsu wa anata no mune no naka ni aru\n真実(しんじつ)はあなたの胸(むね)の中(なか)にある",
                tr: {
                    en: "The truth lies within your heart",
                    ch: "真相就在你的心中",
                    ko: "진실은 당신의 가슴속에 있어"
                },
                d: 79.9
            },
            {
                t: "arashi no umi wo iku toki mo\n嵐(あらし)の海(うみ)を行(い)く時(とき)も",
                tr: {
                    en: "Even when sailing through a stormy sea",
                    ch: "即使航行在暴风雨肆虐的海上",
                    ko: "폭풍우 치는 바다를 나아갈 때도"
                },
                d: 84.6
            },
            {
                t: "kesshite okusuru koto no nai tsuyosa wo\n決(けっ)して臆(おく)することのない強(つよ)さを",
                tr: {
                    en: "The strength to never be intimidated",
                    ch: "永不畏惧的坚强",
                    ko: "결코 두려워하지 않는 강인함을"
                },
                d: 87.5
            },
            {
                t: "kureru kara\nくれるから",
                tr: {
                    en: "Because it gives you that strength",
                    ch: "因为它会给予你这份力量",
                    ko: "그 힘을 줄 테니까"
                },
                d: 95.2
            },
            {
                t: "keredo mo susumu hodo kaze wa tsuyoku\nけれども進(すす)むほど風(かぜ)は強(つよ)く",
                tr: {
                    en: "But the farther we go, the stronger the wind becomes",
                    ch: "然而越是向前，风就越猛烈",
                    ko: "하지만 나아갈수록 바람은 더욱 거세지고"
                },
                d: 118.6
            },
            {
                t: "kibou no hi wa yagate kiete iku\n希(き)望(ぼう)の灯(ひ)はやがて消(き)えていく",
                tr: {
                    en: "The light of hope will eventually fade away",
                    ch: "希望之灯终将渐渐熄灭",
                    ko: "희망의 불빛은 이윽고 사라져 가"
                },
                d: 129.7
            },
            {
                t: "'akari wo yokose' to ubaiai\n「明(あ)かりをよこせ」と奪(うば)い合(あ)い",
                tr: {
                    en: "Fighting over it, crying, 'Give me the light!'",
                    ch: "彼此争抢着，高喊着「把光明给我！」",
                    ko: "'빛을 내놔'라며 서로 빼앗으려 하고"
                },
                d: 139.2
            },
            {
                t: "hate ni hito wa koroshiau\n果(は)てに人(ひと)は殺(ころ)し合(あ)う",
                tr: {
                    en: "In the end, people kill one another",
                    ch: "最终，人们彼此残杀",
                    ko: "끝내 사람들은 서로 죽고 죽이게 돼"
                },
                d: 144.5
            },
            {
                t: "namida nado tou ni karete\n涙(なみだ)などとうに枯(か)れて",
                tr: {
                    en: "Tears had long since dried up",
                    ch: "泪水早已干涸",
                    ko: "눈물 따위는 이미 오래전에 말라 버렸고"
                },
                d: 154.3
            },
            {
                t: "kizuite\n気付(きづ)いて",
                tr: {
                    en: "Realize it",
                    ch: "察觉到吧",
                    ko: "깨달아 줘"
                },
                d: 161.5
            },
            {
                t: "sono me wa tagai wo mitomeru tame\nその目(め)は互(たが)いを認(みと)めるため",
                tr: {
                    en: "Those eyes are meant to acknowledge one another",
                    ch: "那双眼睛是为了彼此认可而存在",
                    ko: "그 눈은 서로를 인정하기 위해"
                },
                d: 162.9
            },
            {
                t: "sono koe wa omoi wo tsutaeru tame\nその声(こえ)は想(おも)いを伝(つた)えるため",
                tr: {
                    en: "That voice is meant to convey your feelings",
                    ch: "那声音是为了传达心意",
                    ko: "그 목소리는 마음을 전하기 위해"
                },
                d: 168.4
            },
            {
                t: "sono te wa daiji na hito to tsunagu\nその手(て)は大(だい)事(じ)な人(ひと)と繋(つな)ぐ",
                tr: {
                    en: "Those hands are meant to connect with someone precious",
                    ch: "那双手是为了与珍视之人相连",
                    ko: "그 손은 소중한 사람과 이어지기 위해"
                },
                d: 174.0
            },
            {
                t: "tame ni aru\nためにある",
                tr: {
                    en: "That's what they're meant for",
                    ch: "正是为了这个目的而存在",
                    ko: "그렇게 하기 위해 존재해"
                },
                d: 179.4
            },
            {
                t: "kono uta ga kikoeteru\nこの歌(うた)が聴(き)こえてる",
                tr: {
                    en: "Can you hear this song?",
                    ch: "你能听见这首歌吗？",
                    ko: "이 노래가 들리고 있어"
                },
                d: 183.9
            },
            {
                t: "sekaijuu no yorube naki mono yo\n世(せ)界(かい)中(じゅう)の寄(よ)る辺(べ)なき者(もの)よ",
                tr: {
                    en: "O you who have nowhere to turn in this world",
                    ch: "啊，这世上无依无靠的人们",
                    ko: "세상 어디에도 의지할 곳 없는 이들이여"
                },
                d: 187.9
            },
            {
                t: "kibou wa anata no mune no naka ni aru\n希(き)望(ぼう)はあなたの胸(むね)の中(なか)にある",
                tr: {
                    en: "Hope lies within your heart",
                    ch: "希望就在你的心中",
                    ko: "희망은 당신의 가슴속에 있어"
                },
                d: 191.5
            },
            {
                t: "moesakaru honoo no naka de mo\n燃(も)え盛(さか)る焔(ほのお)の中(なか)でも",
                tr: {
                    en: "Even in the midst of raging flames",
                    ch: "即使身处熊熊燃烧的烈焰之中",
                    ko: "활활 타오르는 불길 속에서도"
                },
                d: 196.3
            },
            {
                t: "kesshite kizutsuku koto no nai tsuyosa wo\n決(けっ)して傷(きず)つくことのない強(つよ)さを",
                tr: {
                    en: "The strength to never be wounded",
                    ch: "永远不会受伤的坚强",
                    ko: "결코 상처받지 않는 강인함을"
                },
                d: 199.0
            },
            {
                t: "kureru kara\nくれるから",
                tr: {
                    en: "Because it gives you that strength",
                    ch: "因为它会给予你这份力量",
                    ko: "그 힘을 줄 테니까"
                },
                d: 206.8
            },
            {
                t: "sono te de mamorou to shita mono wa\nその手(て)で守(まも)ろうとした者(もの)は",
                tr: {
                    en: "Was the one you tried to protect with those hands",
                    ch: "你曾试图用那双手保护的人",
                    ko: "그 손으로 지키려 했던 사람은"
                },
                d: 218.5
            },
            {
                t: "aisuru mono datta no darou ka\n愛(あい)する者(もの)だったのだろうか",
                tr: {
                    en: "Were they someone you loved?",
                    ch: "是否是你所爱之人呢？",
                    ko: "사랑하는 사람이었던 걸까?"
                },
                d: 221.5
            },
            {
                t: "akaku somatta sono te wo nagamete\n紅(あか)く染(そ)まったその手(て)を眺(なが)めて",
                tr: {
                    en: "Gazing at those hands stained red",
                    ch: "凝视着那双染成鲜红的手",
                    ko: "붉게 물든 그 손을 바라보며"
                },
                d: 224.2
            },
            {
                t: "yatto mizukara ga shite kita orokasa wo\nやっと自(みずか)らがしてきた愚(おろ)かさを",
                tr: {
                    en: "At last, the foolish things you yourself have done",
                    ch: "终于看清自己一直以来所犯下的愚行",
                    ko: "마침내 스스로 저질러 온 어리석음을"
                },
                d: 228.9
            },
            {
                t: "ayamachi to mitomeru sono tsumi wo\n過(あやま)ちと認(みと)めるその罪(つみ)を",
                tr: {
                    en: "The sin of acknowledging them as mistakes",
                    ch: "承认那些过错的罪孽",
                    ko: "잘못이라고 인정하는 그 죄를"
                },
                d: 232.5
            },
            {
                t: "tomedonaku afureru sono namida wo shiru\nとめどなくあふれるその涙(なみだ)を知(し)る",
                tr: {
                    en: "You come to know those endlessly overflowing tears",
                    ch: "理解那无止境满溢而出的泪水",
                    ko: "끝없이 흘러넘치는 그 눈물을 알게 돼"
                },
                d: 235.4
            },
            {
                t: "kono uta ga kikoeteru\nこの歌(うた)が聴(き)こえてる",
                tr: {
                    en: "Can you hear this song?",
                    ch: "你能听见这首歌吗？",
                    ko: "이 노래가 들리고 있어"
                },
                d: 242.7
            },
            {
                t: "inochi aru subete no mono yo\n生命(いのち)ある全(すべ)ての者(もの)よ",
                tr: {
                    en: "O all living beings",
                    ch: "啊，所有拥有生命的存在",
                    ko: "생명을 가진 모든 이들이여"
                },
                d: 246.5
            },
            {
                t: "shinjitsu wa anata no mune no naka ni aru\n真実(しんじつ)はあなたの胸(むね)の中(なか)にある",
                tr: {
                    en: "The truth lies within your heart",
                    ch: "真相就在你的心中",
                    ko: "진실은 당신의 가슴속에 있어"
                },
                d: 250.3
            },
            {
                t: "arashi no umi wa shizumatta\n嵐(あらし)の海(うみ)は静(しず)まった",
                tr: {
                    en: "The stormy sea has grown calm",
                    ch: "暴风雨中的海面已经平静",
                    ko: "폭풍우 치던 바다가 잠잠해졌어"
                },
                d: 254.7
            },
            {
                t: "ushinatta mono wa kazoekirenaku to mo\n失(うしな)ったものは数(かぞ)えきれなくとも",
                tr: {
                    en: "Even if the things we've lost are too many to count",
                    ch: "即使失去的东西多到数不清",
                    ko: "잃어버린 것들을 다 헤아릴 수 없더라도"
                },
                d: 257.7
            },
            {
                t: "kono uta ga kikoeteru\nこの歌(うた)が聴(き)こえてる",
                tr: {
                    en: "Can you hear this song?",
                    ch: "你能听见这首歌吗？",
                    ko: "이 노래가 들리고 있어"
                },
                d: 264.9
            },
            {
                t: "sekaijuu no yorube naki mono yo\n世(せ)界(かい)中(じゅう)の寄(よ)る辺(べ)なき者(もの)よ",
                tr: {
                    en: "O you who have nowhere to turn in this world",
                    ch: "啊，这世上无依无靠的人们",
                    ko: "세상 어디에도 의지할 곳 없는 이들이여"
                },
                d: 268.8
            },
            {
                t: "kibou wa anata no mune no naka ni aru\n希(き)望(ぼう)はあなたの胸(むね)の中(なか)にある",
                tr: {
                    en: "Hope lies within your heart",
                    ch: "希望就在你的心中",
                    ko: "희망은 당신의 가슴속에 있어"
                },
                d: 272.5
            },
            {
                t: "kanashimi no yoru wo koeru toki\n悲(かな)しみの夜(よる)を超(こ)える時(とき)",
                tr: {
                    en: "When you overcome the night of sorrow",
                    ch: "当你跨越悲伤之夜时",
                    ko: "슬픔의 밤을 넘어설 때"
                },
                d: 277.0
            },
            {
                t: "kanarazu anata wa ikite iku tsuyosa wo\n必(かなら)ずあなたは生(い)きていく強(つよ)さを",
                tr: {
                    en: "You will surely find the strength to keep living",
                    ch: "你一定能获得继续活下去的力量",
                    ko: "당신은 반드시 살아갈 힘을"
                },
                d: 280.0
            },
            {
                t: "moteru kara\n持(も)てるから",
                tr: {
                    en: "Because you can find that strength",
                    ch: "因为你一定能够拥有它",
                    ko: "가질 수 있을 테니까"
                },
                d: 287.6
            }
		]
	},
    lyric_collage: {
		message: "♪ MUSIC [ reche : Collage ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "dareka no koe ga shita\n誰(だれ)かの声(こえ)がした",
                tr: {
                    en: "I heard someone's voice",
                    ch: "听见了某个人的声音",
                    ko: "누군가의 목소리가 들렸어"
                },
                d: 0.4
            },
            {
                t: "tooku no hou kara\n遠(とお)くの方(ほう)から",
                tr: {
                    en: "From somewhere far away",
                    ch: "从遥远的地方传来",
                    ko: "저 멀리서부터"
                },
                d: 3.5
            },
            {
                t: "akari no nai heya de\n灯(あか)りの無(な)い部屋(へや)で",
                tr: {
                    en: "In a room without light",
                    ch: "在没有灯光的房间里",
                    ko: "불빛 하나 없는 방에서"
                },
                d: 6.1
            },
            {
                t: "iro wo tsukete\n色(いろ)を付(つ)けて",
                tr: {
                    en: "Adding color",
                    ch: "为它添上色彩",
                    ko: "색을 입히고"
                },
                d: 8.7
            },
            {
                t: "kaketa mama no tsume\n欠(か)けたままの爪(つめ)",
                tr: {
                    en: "Nails still chipped",
                    ch: "依然残缺的指甲",
                    ko: "여전히 깨진 손톱"
                },
                d: 11.2
            },
            {
                t: "hibi wo yoseatsume\n日々(ひび)を寄(よ)せ集(あつ)め",
                tr: {
                    en: "Gathering up the days",
                    ch: "将每一天汇集起来",
                    ko: "하루하루를 모아"
                },
                d: 14.0
            },
            {
                t: "tsugihagi no naka ni iru\n継(つ)ぎ接(は)ぎの中(なか)に居(い)る",
                tr: {
                    en: "Living among the patches and stitches",
                    ch: "身处拼拼补补的世界之中",
                    ko: "기워 붙인 조각들 속에 있어"
                },
                d: 16.5
            },
            {
                t: "nee hitomi wo tojireba\nねぇ瞳(ひとみ)を閉(と)じれば",
                tr: {
                    en: "Hey, if I close my eyes",
                    ch: "呐，如果闭上双眼",
                    ko: "있잖아, 눈을 감으면"
                },
                d: 31.0
            },
            {
                t: "aato wa shinu no ka\nアートは死(し)ぬのか",
                tr: {
                    en: "Does art die?",
                    ch: "艺术会消亡吗？",
                    ko: "예술은 죽는 걸까?"
                },
                d: 34.5
            },
            {
                t: "kangaeru koto mo dekinai mama\n考(かんが)えることもできないまま",
                tr: {
                    en: "Without even being able to think",
                    ch: "甚至连思考都做不到",
                    ko: "생각조차 하지 못한 채"
                },
                d: 37.3
            },
            {
                t: "muhyoujou na choukoku\n無(む)表(ひょう)情(じょう)な彫(ちょう)刻(こく)",
                tr: {
                    en: "An expressionless sculpture",
                    ch: "一尊毫无表情的雕像",
                    ko: "무표정한 조각상"
                },
                d: 42.2
            },
            {
                t: "misekake no doutoku\n見(み)せかけの道徳(どうとく)",
                tr: {
                    en: "Morality that's only for show",
                    ch: "徒有其表的道德",
                    ko: "겉치레뿐인 도덕"
                },
                d: 44.8
            },
            {
                t: "kanawanai yume wo miru\n叶(かな)わない夢(ゆめ)を見(み)る",
                tr: {
                    en: "I dream of something that will never come true",
                    ch: "做着无法实现的梦",
                    ko: "이루어질 수 없는 꿈을 꿔"
                },
                d: 47.8
            },
            {
                t: "shinjitsu no uso ni kizuite hoshii no\n真実(しんじつ)の嘘(うそ)に気付(きづ)いて欲(ほ)しいの",
                tr: {
                    en: "I want you to notice the lie hidden within the truth",
                    ch: "我希望你能察觉真实中的谎言",
                    ko: "진실 속에 숨겨진 거짓을 알아차려 줬으면 해"
                },
                d: 53.3
            },
            {
                t: "itai hodo ni\n痛(いた)いほどに",
                tr: {
                    en: "So painfully",
                    ch: "痛彻心扉地",
                    ko: "아플 정도로"
                },
                d: 58.5
            },
            {
                t: "machigae sae mo kirikizande\n間(ま)違(ちが)えさえも切(き)り刻(きざ)んで",
                tr: {
                    en: "Even carving mistakes into pieces",
                    ch: "甚至将错误也一一切碎",
                    ko: "실수마저 산산이 잘라 내며"
                },
                d: 62.6
            },
            {
                t: "hitasura narabete\nひたすら並(なら)べて",
                tr: {
                    en: "Endlessly lining them up",
                    ch: "只是不停地排列着",
                    ko: "그저 끊임없이 늘어놓고"
                },
                d: 65.1
            },
            {
                t: "awasete dekita madara na kanjou wo\n合(あ)わせてできた斑(まだら)な感(かん)情(じょう)を",
                tr: {
                    en: "The mottled feelings formed by putting them together",
                    ch: "将拼凑而成的斑驳情感",
                    ko: "그렇게 모아 만들어진 얼룩덜룩한 감정을"
                },
                d: 67.7
            },
            {
                t: "mite itan da\n見(み)ていたんだ",
                tr: {
                    en: "I was watching",
                    ch: "我一直注视着",
                    ko: "바라보고 있었어"
                },
                d: 71.6
            },
            {
                t: "ai wo komete tsumugidashita\n愛(あい)を込(こ)めて紡(つむ)ぎ出(だ)した",
                tr: {
                    en: "Woven together with love",
                    ch: "倾注爱意编织而成",
                    ko: "사랑을 담아 엮어 냈어"
                },
                d: 72.9
            },
            {
                t: "kirei na kotoba ga\n綺(き)麗(れい)な言(こと)葉(ば)が",
                tr: {
                    en: "Beautiful words",
                    ch: "美丽的话语",
                    ko: "아름다운 말들이"
                },
                d: 75.6
            },
            {
                t: "nodo no oku wo hidoku kogashite iru\n喉(のど)の奥(おく)を酷(ひど)く焦(こ)がしている",
                tr: {
                    en: "Are burning deep in my throat",
                    ch: "正灼烧着我的喉咙深处",
                    ko: "목구멍 깊은 곳을 심하게 태우고 있어"
                },
                d: 78.1
            },
            {
                t: "ijou na hodo\n異(い)常(じょう)なほど",
                tr: {
                    en: "To an abnormal degree",
                    ch: "到了异常的程度",
                    ko: "이상할 정도로"
                },
                d: 81.9
            },
            {
                t: "nee kotoba wo kawaseba\nねぇ言(こと)葉(ば)を交(か)わせば",
                tr: {
                    en: "Hey, if we exchange words",
                    ch: "呐，如果我们彼此交谈",
                    ko: "있잖아, 서로 말을 나누면"
                },
                d: 93.0
            },
            {
                t: "kodoku ja nai no ka\n孤(こ)独(どく)じゃ無(な)いのか",
                tr: {
                    en: "Wouldn't that mean we're not alone?",
                    ch: "这样不就不再孤独了吗？",
                    ko: "그럼 외롭지 않은 거 아닐까?"
                },
                d: 97.0
            },
            {
                t: "kangaeru koto ni tsukarehatete\n考(かんが)えることに疲(つか)れ果(は)てて",
                tr: {
                    en: "Utterly exhausted from thinking",
                    ch: "因思考而精疲力尽",
                    ko: "생각하는 일에 완전히 지쳐 버리고"
                },
                d: 99.5
            },
            {
                t: "mioboe no nai fude\n見(み)覚(おぼ)えのない筆(ふで)",
                tr: {
                    en: "A brush I've never seen before",
                    ch: "一支从未见过的画笔",
                    ko: "본 적 없는 붓"
                },
                d: 104.4
            },
            {
                t: "karisome no naifu de\nかりそめのナイフで",
                tr: {
                    en: "With a makeshift knife",
                    ch: "用一把暂时的刀",
                    ko: "임시방편의 칼로"
                },
                d: 107.1
            },
            {
                t: "kezuritoru you ni ima\n削(けず)り取(と)るように今(いま)",
                tr: {
                    en: "Now, as if carving something away",
                    ch: "此刻，如同将某物削去一般",
                    ko: "지금, 무언가를 깎아 내듯이"
                },
                d: 110.2
            },
            {
                t: "koboreochita namida de nijinda iro ga\nこぼれ落(お)ちた涙(なみだ)で滲(にじ)んだ色(いろ)が",
                tr: {
                    en: "The colors blurred by fallen tears",
                    ch: "被滑落的泪水晕染开的色彩",
                    ko: "흘러내린 눈물에 번져 버린 색이"
                },
                d: 115.1
            },
            {
                t: "mita koto nai hodo\n見(み)たことないほど",
                tr: {
                    en: "More than I've ever seen",
                    ch: "美得前所未见",
                    ko: "지금껏 본 적 없을 만큼"
                },
                d: 124.8
            },
            {
                t: "kirei na ao ni somatta\n綺(き)麗(れい)な青(あお)に染(そ)まった",
                tr: {
                    en: "Dyed in a beautiful blue",
                    ch: "染上了美丽的蓝色",
                    ko: "아름다운 푸른빛으로 물들었어"
                },
                d: 129.3
            },
            {
                t: "machigaete itatte\n間(ま)違(ちが)えていたって",
                tr: {
                    en: "Even if I was wrong",
                    ch: "即使曾经犯下错误",
                    ko: "잘못된 선택이었다 해도"
                },
                d: 137.7
            },
            {
                t: "kurikaeshi motomete ita\n繰(く)り返(かえ)し求(もと)めていた",
                tr: {
                    en: "I kept seeking it again and again",
                    ch: "我曾一次又一次地追寻",
                    ko: "몇 번이고 계속 갈망하고 있었어"
                },
                d: 139.9
            },
            {
                t: "ikutsuka no egoizumu wo gisei ni shite\nいくつかのエゴイズムを犠(ぎ)牲(せい)にして",
                tr: {
                    en: "Sacrificing some of my selfishness",
                    ch: "牺牲掉一些自我主义",
                    ko: "몇 가지 이기심을 희생하면서"
                },
                d: 142.3
            },
            {
                t: "ai wo shiritakatta\n愛(あい)を知(し)りたかった",
                tr: {
                    en: "I wanted to know what love was",
                    ch: "我曾渴望了解爱",
                    ko: "사랑을 알고 싶었어"
                },
                d: 148.0
            },
            {
                t: "kono omoi wa kanawanai no\nこの想(おも)いは叶(かな)わないの",
                tr: {
                    en: "Will these feelings never come true?",
                    ch: "这份心意终究无法实现吗？",
                    ko: "이 마음은 이루어질 수 없는 걸까?"
                },
                d: 150.0
            },
            {
                t: "sayonara no toki ni soba ni ite kuretara\nさよならの時(とき)に側(そば)に居(い)てくれたら",
                tr: {
                    en: "If only you could stay by my side when we say goodbye",
                    ch: "如果告别之时你能陪在我身边",
                    ko: "이별의 순간에 곁에 있어 준다면"
                },
                d: 152.9
            },
            {
                t: "machigae sae mo kirikizande\n間(ま)違(ちが)えさえも切(き)り刻(きざ)んで",
                tr: {
                    en: "Even carving mistakes into pieces",
                    ch: "甚至将错误也一一切碎",
                    ko: "실수마저 산산이 잘라 내며"
                },
                d: 159.7
            },
            {
                t: "hitasura narabete\nひたすら並(なら)べて",
                tr: {
                    en: "Endlessly lining them up",
                    ch: "只是不停地排列着",
                    ko: "그저 끊임없이 늘어놓고"
                },
                d: 162.5
            },
            {
                t: "awasete dekita madara na kanjou wo\n合(あ)わせてできた斑(まだら)な感(かん)情(じょう)を",
                tr: {
                    en: "The mottled feelings formed by putting them together",
                    ch: "将拼凑而成的斑驳情感",
                    ko: "그렇게 모아 만들어진 얼룩덜룩한 감정을"
                },
                d: 165.0
            },
            {
                t: "mite itan da\n見(み)ていたんだ",
                tr: {
                    en: "I was watching",
                    ch: "我一直注视着",
                    ko: "바라보고 있었어"
                },
                d: 168.8
            },
            {
                t: "ai wo komete tsumugidashita\n愛(あい)を込(こ)めて紡(つむ)ぎ出(だ)した",
                tr: {
                    en: "Woven together with love",
                    ch: "倾注爱意编织而成",
                    ko: "사랑을 담아 엮어 냈어"
                },
                d: 170.2
            },
            {
                t: "kirei na kotoba ga\n綺(き)麗(れい)な言(こと)葉(ば)が",
                tr: {
                    en: "Beautiful words",
                    ch: "美丽的话语",
                    ko: "아름다운 말들이"
                },
                d: 172.5
            },
            {
                t: "nodo no oku wo hidoku kogashite iru\n喉(のど)の奥(おく)を酷(ひど)く焦(こ)がしている",
                tr: {
                    en: "Are burning deep in my throat",
                    ch: "正灼烧着我的喉咙深处",
                    ko: "목구멍 깊은 곳을 심하게 태우고 있어"
                },
                d: 175.4
            },
            {
                t: "ijou na hodo\n異(い)常(じょう)なほど",
                tr: {
                    en: "To an abnormal degree",
                    ch: "到了异常的程度",
                    ko: "이상할 정도로"
                },
                d: 179.3
            },
            {
                t: "torinokosareta aijou mo\n取(と)り残(のこ)された愛(あい)情(じょう)も",
                tr: {
                    en: "Even the affection left behind",
                    ch: "就连被遗留下来的爱意",
                    ko: "남겨져 버린 애정도"
                },
                d: 190.9
            },
            {
                t: "deawanakatta itami mo\n出会(であ)わなかった痛(いた)みも",
                tr: {
                    en: "Even the pain of never having met",
                    ch: "就连未曾相遇的痛苦",
                    ko: "만나지 못했던 아픔도"
                },
                d: 193.7
            },
            {
                t: "hora tsunagiawasete dekiru\nほら繋(つな)ぎ合(あ)わせて出来(でき)る",
                tr: {
                    en: "Look, they can be joined together",
                    ch: "看吧，将它们拼接起来就能做到",
                    ko: "봐, 서로 이어 붙이면 만들어져"
                },
                d: 197.1
            }
		]
	},
    lyric_keshin: {
		message: "♪ MUSIC [ Do As Infinity : 化身の獣 ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "migi tonari no yaiba wo nadeteru\n右(みぎ)隣(となり)の刃(やいば)を撫(な)でてる",
                tr: {
                    en: "I'm stroking the blade to my right",
                    ch: "我正抚摸着右侧的刀刃",
                    ko: "오른쪽 옆의 칼날을 쓰다듬고 있어"
                },
                d: 22.8
            },
            {
                t: "ware wa nanimono ka\n我(われ)は何者(なにもの)か",
                tr: {
                    en: "Who am I?",
                    ch: "我究竟是谁？",
                    ko: "나는 대체 누구인가?"
                },
                d: 28.1
            },
            {
                t: "nanimono darou ka\n何者(なにもの)だろうか",
                tr: {
                    en: "What kind of person could I be?",
                    ch: "我究竟会是怎样的人呢？",
                    ko: "나는 과연 어떤 사람일까?"
                },
                d: 30.8
            },
            {
                t: "hidari ni misueta mirai ni ima\n左(ひだり)に見据(みす)えた未(み)来(らい)に今(いま)",
                tr: {
                    en: "Now, toward the future I've set my sights on",
                    ch: "此刻，朝着我所注视的未来",
                    ko: "지금, 왼편에 바라보았던 미래를 향해"
                },
                d: 33.7
            },
            {
                t: "kakugo shite idomu ibaramichi tote\n覚(かく)悟(ご)して挑(いど)む荊(いばら)道(みち)とて",
                tr: {
                    en: "Even the thorny path I face with determination",
                    ch: "即使是我下定决心挑战的荆棘之路",
                    ko: "각오하고 맞서는 가시밭길이라 해도"
                },
                d: 39.0
            },
            {
                t: "onore no ikizama sa\n己(おのれ)の生(い)き様(ざま)さ",
                tr: {
                    en: "That's my way of life",
                    ch: "这就是我的生存之道",
                    ko: "이것이 나의 삶의 방식이야"
                },
                d: 44.8
            },
            {
                t: "jaki agaki no hate\n邪(じゃ)気(き)足掻(あが)きの果(は)て",
                tr: {
                    en: "At the end of wicked struggles",
                    ch: "在邪念与挣扎的尽头",
                    ko: "사악한 발버둥의 끝에서"
                },
                d: 55.1
            },
            {
                t: "omae ga miseta gyousou\nお前(まえ)が見(み)せた形(ぎょう)相(そう)",
                tr: {
                    en: "The expression you showed me",
                    ch: "你所展现出的那副面容",
                    ko: "네가 보여 준 그 흉악한 표정"
                },
                d: 57.4
            },
            {
                t: "chirigiwa no tawagoto\n散(ち)り際(ぎわ)の戯言(ざれごと)",
                tr: {
                    en: "The nonsense spoken at the moment of death",
                    ch: "临终之际的胡言乱语",
                    ko: "죽음을 앞둔 순간의 헛소리"
                },
                d: 60.4
            },
            {
                t: "saigo ni ichigeki kurawaseru\n最期(さいご)に一撃(いちげき)くらわせる",
                tr: {
                    en: "I'll land one final blow",
                    ch: "最后再给你致命一击",
                    ko: "마지막으로 일격을 먹여 주겠어"
                },
                d: 62.9
            },
            {
                t: "ware ima abaita kono yokotawaru ratai wa\n我(われ) 今(いま)暴(あば)いたこの横(よこ)たわる裸(ら)体(たい)は",
                tr: {
                    en: "This naked body lying here, which I've just exposed",
                    ch: "如今我揭露的这具横卧着的裸体",
                    ko: "지금 내가 밝혀낸 이곳에 누워 있는 나체는"
                },
                d: 66.0
            },
            {
                t: "motome aegu dake no tada no kemonodatta\n求(もと)め喘(あえ)ぐだけのただの化獣(けもの)だった",
                tr: {
                    en: "Was nothing but a beast that only yearned and panted",
                    ch: "不过是一只只会渴求与喘息的野兽",
                    ko: "갈망하며 헐떡이기만 하는 한낱 괴수였어"
                },
                d: 71.6
            },
            {
                t: "saisan uragiri ai ni somuki\n再三(さいさん) 裏(うら)切(ぎ)り 愛(あい)に背(そむ)き",
                tr: {
                    en: "Again and again, betraying and turning away from love",
                    ch: "一次又一次地背叛，背弃爱情",
                    ko: "몇 번이고 배신하며 사랑을 등지고"
                },
                d: 77.6
            },
            {
                t: "manzokuge na emi hin mo arya shinai\n満足気(まんぞくげ)な笑(え)み 品(ひん)もありゃしない",
                tr: {
                    en: "A smug smile, without a shred of dignity",
                    ch: "那副心满意足的笑容，毫无品格可言",
                    ko: "만족스러운 듯한 미소, 품위라곤 전혀 없어"
                },
                d: 82.7
            },
            {
                t: "utsutsu wo nukashita sono daishou\nうつつを抜(ぬ)かしたその代(だい)償(しょう)",
                tr: {
                    en: "The price of losing myself in that obsession",
                    ch: "沉迷其中所付出的代价",
                    ko: "무언가에 빠져 정신을 놓았던 그 대가"
                },
                d: 88.4
            },
            {
                t: "ukiyo no saihate kodoku na matsuei\n浮(うき)世(よ)の最(さい)果(は)て 孤(こ)独(どく)な末裔(まつえい)",
                tr: {
                    en: "At the edge of this fleeting world, a lonely descendant",
                    ch: "浮世的尽头，孤独的后裔",
                    ko: "덧없는 세상의 끝자락, 고독한 후예"
                },
                d: 93.6
            },
            {
                t: "omae no ikizama sa\nお前(まえ)の生(い)き様(ざま)さ",
                tr: {
                    en: "That's your way of life",
                    ch: "这就是你的生存之道",
                    ko: "이것이 너의 삶의 방식이야"
                },
                d: 99.4
            },
            {
                t: "bake no kawa hagashi\n化(ば)けの皮(かわ)剥(は)がし",
                tr: {
                    en: "Tearing away the mask",
                    ch: "揭下伪装的外皮",
                    ko: "가면을 벗겨 내고"
                },
                d: 109.6
            },
            {
                t: "omae ga sarashita honshou\nお前(まえ)が晒(さら)した本(ほん)性(しょう)",
                tr: {
                    en: "The true nature you exposed",
                    ch: "你所暴露出的本性",
                    ko: "네가 드러낸 본성"
                },
                d: 112.0
            },
            {
                t: "hodasareta mi wa tada\n絆(ほだ)された身(み)はただ",
                tr: {
                    en: "The one bound by affection is left with nothing but...",
                    ch: "被情感束缚的身躯只能……",
                    ko: "정에 얽매인 몸은 그저"
                },
                d: 115.3
            },
            {
                t: "yuku ate mo naku samayou\n行(ゆ)くあてもなく彷徨(さまよ)う",
                tr: {
                    en: "Wandering with nowhere to go",
                    ch: "漫无目的地徘徊",
                    ko: "갈 곳도 없이 방황해"
                },
                d: 117.4
            },
            {
                t: "ware ima abaita kono yokotawaru ratai wa\n我(われ) 今(いま)暴(あば)いたこの横(よこ)たわる裸(ら)体(たい)は",
                tr: {
                    en: "This naked body lying here, which I've just exposed",
                    ch: "如今我揭露的这具横卧着的裸体",
                    ko: "지금 내가 밝혀낸 이곳에 누워 있는 나체는"
                },
                d: 120.7
            },
            {
                t: "kiba wo kakushite ita tada no kemonodatta\n牙(きば)を隠(かく)していたただの化獣(けもの)だった",
                tr: {
                    en: "Was nothing but a beast that had hidden its fangs",
                    ch: "不过是一只隐藏着獠牙的野兽",
                    ko: "송곳니를 숨기고 있던 한낱 괴수였어"
                },
                d: 126.2
            },
            {
                t: "aa kono yo wa\n嗚呼(ああ) この世(よ)は",
                tr: {
                    en: "Ah, this world...",
                    ch: "啊，这个世界……",
                    ko: "아아, 이 세상은"
                },
                d: 132.3
            },
            {
                t: "aa yoku bakari\n嗚呼(ああ) 欲(よく)ばかり",
                tr: {
                    en: "Ah, filled with nothing but desire",
                    ch: "啊，尽是欲望",
                    ko: "아아, 욕망으로 가득할 뿐"
                },
                d: 136.3
            },
            {
                t: "aa\n嗚呼(ああ)",
                tr: {
                    en: "Ah...",
                    ch: "啊……",
                    ko: "아아……"
                },
                d: 154.7
            },
            {
                t: "bake no kawa hagashi\n化(ば)けの皮(かわ)剥(は)がし",
                tr: {
                    en: "Tearing away the mask",
                    ch: "揭下伪装的外皮",
                    ko: "가면을 벗겨 내고"
                },
                d: 156.1
            },
            {
                t: "omae ga sarashita honshou\nお前(まえ)が晒(さら)した本(ほん)性(しょう)",
                tr: {
                    en: "The true nature you exposed",
                    ch: "你所暴露出的本性",
                    ko: "네가 드러낸 본성"
                },
                d: 158.3
            },
            {
                t: "hodasareta mi wa tada\n絆(ほだ)された身(み)はただ",
                tr: {
                    en: "The one bound by affection is left with nothing but...",
                    ch: "被情感束缚的身躯只能……",
                    ko: "정에 얽매인 몸은 그저"
                },
                d: 161.7
            },
            {
                t: "yuku ate mo naku samayou\n行(ゆ)くあてもなく彷徨(さまよ)う",
                tr: {
                    en: "Wandering with nowhere to go",
                    ch: "漫无目的地徘徊",
                    ko: "갈 곳도 없이 방황해"
                },
                d: 163.8
            },
            {
                t: "ware ima abaita kono yokotawaru ratai wa\n我(われ) 今(いま)暴(あば)いたこの横(よこ)たわる裸(ら)体(たい)は",
                tr: {
                    en: "This naked body lying here, which I've just exposed",
                    ch: "如今我揭露的这具横卧着的裸体",
                    ko: "지금 내가 밝혀낸 이곳에 누워 있는 나체는"
                },
                d: 167.2
            },
            {
                t: "kiba wo kakushite ita tada no kemonodatta\n牙(きば)を隠(かく)していたただの化獣(けもの)だった",
                tr: {
                    en: "Was nothing but a beast that had hidden its fangs",
                    ch: "不过是一只隐藏着獠牙的野兽",
                    ko: "송곳니를 숨기고 있던 한낱 괴수였어"
                },
                d: 172.5
            },
            {
                t: "aa kono yo wa\n嗚呼(ああ) この世(よ)は",
                tr: {
                    en: "Ah, this world...",
                    ch: "啊，这个世界……",
                    ko: "아아, 이 세상은"
                },
                d: 178.6
            },
            {
                t: "aa yoku bakari\n嗚呼(ああ) 欲(よく)ばかり",
                tr: {
                    en: "Ah, filled with nothing but desire",
                    ch: "啊，尽是欲望",
                    ko: "아아, 욕망으로 가득할 뿐"
                },
                d: 182.8
            },
            {
                t: "aa kono yo wa\n嗚呼(ああ) この世(よ)は",
                tr: {
                    en: "Ah, this world...",
                    ch: "啊，这个世界……",
                    ko: "아아, 이 세상은"
                },
                d: 189.4
            },
            {
                t: "aa yoku bakari\n嗚呼(ああ) 欲(よく)ばかり",
                tr: {
                    en: "Ah, filled with nothing but desire",
                    ch: "啊，尽是欲望",
                    ko: "아아, 욕망으로 가득할 뿐"
                },
                d: 193.4
            }
		]
	},
    lyric_black_bullet: {
		message: "♪ MUSIC [ fripSide : Black Bullet ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "hibiware kowareyuku\nひび割(わ)れ壊(こわ)れゆく",
                tr: {
                    en: "Cracking and falling apart",
                    ch: "逐渐破裂、支离破碎",
                    ko: "금이 가고 부서져 가"
                },
                d: 25.3
            },
            {
                t: "sekai wa hateshinaku\n世(せ)界(かい)は果(は)てしなく",
                tr: {
                    en: "The world is boundless",
                    ch: "世界无边无际",
                    ko: "세상은 끝없이 펼쳐지고"
                },
                d: 28.4
            },
            {
                t: "michinaru souzou ga\n未知(みち)なる創造(そうぞう)が",
                tr: {
                    en: "An unknown creation",
                    ch: "未知的创造",
                    ko: "미지의 창조가"
                },
                d: 31.4
            },
            {
                t: "ima chitsujo wo nakushiteru\nいま秩序(ちつじょ)を無(な)くしてる",
                tr: {
                    en: "Is losing its order now",
                    ch: "如今正逐渐失去秩序",
                    ko: "지금 질서를 잃어 가고 있어"
                },
                d: 34.4
            },
            {
                t: "kasaneau itami ga\n重(かさ)ね合(あ)う痛(いた)みが",
                tr: {
                    en: "The pain we share",
                    ch: "交织在一起的痛苦",
                    ko: "서로 겹쳐지는 아픔이"
                },
                d: 37.7
            },
            {
                t: "kurikaesu genjitsu\n繰(く)り返(かえ)す現実(げんじつ)",
                tr: {
                    en: "The reality that repeats",
                    ch: "不断重复的现实",
                    ko: "되풀이되는 현실"
                },
                d: 40.7
            },
            {
                t: "Kimi to no mainichi ga\n君(きみ)との毎日(まいにち)が",
                tr: {
                    en: "Every day spent with you",
                    ch: "与你共度的每一天",
                    ko: "너와 함께하는 매일이"
                },
                d: 43.9
            },
            {
                t: "sono yami ni imi wo nageta\nその闇(やみ)に意味(いみ)を投(な)げた",
                tr: {
                    en: "Cast meaning into that darkness",
                    ch: "向那片黑暗赋予了意义",
                    ko: "그 어둠에 의미를 던졌어"
                },
                d: 46.5
            },
            {
                t: "sashishimeshita michi wo\n指(さ)し示(しめ)した道(みち)を",
                tr: {
                    en: "The path that was pointed out",
                    ch: "沿着那条指引出的道路",
                    ko: "가리켜 보였던 길을"
                },
                d: 50.2
            },
            {
                t: "kagayakasetai kara\n輝(かがや)かせたいから",
                tr: {
                    en: "Because I want to make it shine",
                    ch: "因为我想让它绽放光芒",
                    ko: "빛나게 하고 싶으니까"
                },
                d: 53.2
            },
            {
                t: "kuroi kono juudan ga ima\n黒(くろ)いこの銃(じゅう)弾(だん)がいま",
                tr: {
                    en: "This black bullet, right now",
                    ch: "这颗黑色的子弹，此刻",
                    ko: "이 검은 총알이 지금"
                },
                d: 56.3
            },
            {
                t: "subete wo uchinuku\n全(すべ)てを撃(う)ち抜(ぬ)く",
                tr: {
                    en: "Will pierce through everything",
                    ch: "将贯穿一切",
                    ko: "모든 것을 꿰뚫어"
                },
                d: 59.4
            },
            {
                t: "akaku moeru sono manazashi ni\n赤(あか)く燃(も)えるその眼差(まなざ)しに",
                tr: {
                    en: "In those eyes burning red",
                    ch: "在那双赤红燃烧的眼眸中",
                    ko: "붉게 타오르는 그 눈빛에"
                },
                d: 62.0
            },
            {
                t: "atsuku hibiku inochi no kodou\n熱(あつ)く響(ひび)く命(いのち)の鼓(こ)動(どう)",
                tr: {
                    en: "The heartbeat of life echoes passionately",
                    ch: "生命的心跳炽热地回响",
                    ko: "뜨겁게 울려 퍼지는 생명의 고동"
                },
                d: 65.2
            },
            {
                t: "tsuyoku fukaku tsuranuite yuku\n強(つよ)く深(ふか)く貫(つらぬ)いていく",
                tr: {
                    en: "Piercing through, strong and deep",
                    ch: "强而有力地深深贯穿",
                    ko: "강하고 깊게 꿰뚫고 나아가"
                },
                d: 68.2
            },
            {
                t: "shinjitsu wo 「Black and red bullet」\n真実(しんじつ)を 「Black and red bullet」",
                tr: {
                    en: "The truth 「Black and red bullet」",
                    ch: "真实 「Black and red bullet」",
                    ko: "진실을 「Black and red bullet」"
                },
                d: 71.6
            },
            {
                t: "kizudarake no kokoro moyashite\n傷(きず)だらけの心(こころ)燃(も)やして",
                tr: {
                    en: "Setting my wounded heart ablaze",
                    ch: "让伤痕累累的心燃烧起来",
                    ko: "상처투성이인 마음을 불태우며"
                },
                d: 74.3
            },
            {
                t: "kimi to asu wo kiri hirakitai\n君(きみ)と明日(あす)を切(き)り開(ひら)きたい",
                tr: {
                    en: "I want to carve out tomorrow with you",
                    ch: "我想与你一起开创明天",
                    ko: "너와 함께 내일을 개척하고 싶어"
                },
                d: 77.5
            },
            {
                t: "kono karada ni subete wo komete\nこの躰(からだ)に全(すべ)てを込(こ)めて",
                tr: {
                    en: "Putting everything into this body",
                    ch: "将一切倾注于这具身体",
                    ko: "이 몸에 모든 것을 담아서"
                },
                d: 80.6
            },
            {
                t: "tatakau yo 「Black and red bullet」\n闘(たたか)うよ 「Black and red bullet」",
                tr: {
                    en: "I will fight 「Black and red bullet」",
                    ch: "我会战斗 「Black and red bullet」",
                    ko: "싸울 거야 「Black and red bullet」"
                },
                d: 83.9
            },
            {
                t: "kibou wo shinjite\n希(き)望(ぼう)を信(しん)じて",
                tr: {
                    en: "Believing in hope",
                    ch: "相信希望",
                    ko: "희망을 믿으며"
                },
                d: 87.0
            },
            {
                t: "hagukumi kowasareta\n育(はぐく)み壊(こわ)された",
                tr: {
                    en: "Nurtured, then destroyed",
                    ch: "曾被孕育，却又遭到摧毁",
                    ko: "길러지고, 그리고 부서진"
                },
                d: 102.7
            },
            {
                t: "kanashii sono kioku\n哀(かな)しいその記(き)憶(おく)",
                tr: {
                    en: "Those sorrowful memories",
                    ch: "那段悲伤的记忆",
                    ko: "그 슬픈 기억"
                },
                d: 105.7
            },
            {
                t: "te ni shita kono karada\n手(て)にしたこの躰(からだ)",
                tr: {
                    en: "This body I have obtained",
                    ch: "这具终于得到的身体",
                    ko: "손에 넣은 이 몸"
                },
                d: 108.9
            },
            {
                t: "itsukaraka iki hisometa\nいつからか息(いき)潜(ひそ)めた",
                tr: {
                    en: "At some point, I began holding my breath",
                    ch: "不知从何时起，悄然屏住了呼吸",
                    ko: "어느샌가 숨을 죽였어"
                },
                d: 111.7
            },
            {
                t: "mugen ni tachitsukushi\n夢幻(む)(げん)に立(た)ち尽(つ)くし",
                tr: {
                    en: "Standing motionless in an illusion",
                    ch: "伫立在虚幻之中",
                    ko: "몽환 속에 우두커니 서서"
                },
                d: 115.2
            },
            {
                t: "sagashiteta yuuki wa\n捜(さが)してた勇気(ゆう)(き)は",
                tr: {
                    en: "The courage I had been searching for",
                    ch: "一直寻找的勇气",
                    ko: "계속 찾아 헤매던 용기는"
                },
                d: 118.2
            },
            {
                t: "chiisana kimi no naka ni\n小(ちい)さな君(きみ)の中(なか)に",
                tr: {
                    en: "Inside the little you",
                    ch: "就在小小的你心中",
                    ko: "작은 네 안에"
                },
                d: 121.3
            },
            {
                t: "yawarakaku yadotteta\n柔(やわ)らかく宿(やど)ってた",
                tr: {
                    en: "Had gently taken root",
                    ch: "曾温柔地寄宿其中",
                    ko: "부드럽게 깃들어 있었어"
                },
                d: 124.3
            },
            {
                t: "katachi wo nakushiteku\n形(かたち)を失(な)くしてく",
                tr: {
                    en: "Gradually losing its shape",
                    ch: "逐渐失去形体",
                    ko: "형태를 잃어 가"
                },
                d: 127.4
            },
            {
                t: "aimai na shinri ni\n曖昧(あいまい)な真(しん)理(り)に",
                tr: {
                    en: "To an ambiguous truth",
                    ch: "面对暧昧不明的真理",
                    ko: "모호한 진리에"
                },
                d: 130.5
            },
            {
                t: "tachimukau sono seigi wo\n立(た)ち向(む)かうその正(せい)義(ぎ)を",
                tr: {
                    en: "That justice I stand up for",
                    ch: "那份勇于面对一切的正义",
                    ko: "맞서 싸우는 그 정의를"
                },
                d: 133.6
            },
            {
                t: "mamotte ikiru kara\n護(まも)って生(い)きるから",
                tr: {
                    en: "Because I will live to protect it",
                    ch: "因为我会为了守护它而活下去",
                    ko: "지키며 살아갈 테니까"
                },
                d: 136.6
            },
            {
                t: "kimi to tobou hatenai yume ni\n君(きみ)と跳(と)ぼう 果(は)てない夢(ゆめ)に",
                tr: {
                    en: "Let's leap together into an endless dream",
                    ch: "与你一同跃向无尽的梦想",
                    ko: "너와 함께 끝없는 꿈을 향해 뛰어오르자"
                },
                d: 139.4
            },
            {
                t: "mukau kokoro shinsoku no kaze\n向(む)かう心(こころ) 神速(しんそく)の風(かぜ)",
                tr: {
                    en: "A heart moving forward, a wind of incredible speed",
                    ch: "勇往直前的心，如神速之风",
                    ko: "나아가는 마음, 신속의 바람"
                },
                d: 142.5
            },
            {
                t: "motto hayaku uchi yabutteku\nもっと速(はや)く撃(う)ち破(やぶ)ってく",
                tr: {
                    en: "Breaking through even faster",
                    ch: "以更快的速度突破一切",
                    ko: "더욱 빠르게 깨뜨리고 나아가"
                },
                d: 145.8
            },
            {
                t: "genkai wo 「Black and red bullet」\n限界(げんかい)を 「Black and red bullet」",
                tr: {
                    en: "The limits 「Black and red bullet」",
                    ch: "极限 「Black and red bullet」",
                    ko: "한계를 「Black and red bullet」"
                },
                d: 149.0
            },
            {
                t: "kizudarake no kokoro wo daite\n傷(きず)だらけの心(こころ)を抱(だ)いて",
                tr: {
                    en: "Embracing my wounded heart",
                    ch: "怀抱着伤痕累累的心",
                    ko: "상처투성이인 마음을 끌어안고"
                },
                d: 151.9
            },
            {
                t: "tsumugu asu wo hikiyoseru kara\n紡(つむ)ぐ明日(あす)を引(ひ)き寄(よ)せるから",
                tr: {
                    en: "Because I will draw the future we weave closer",
                    ch: "因为我会将编织出的明天拉近",
                    ko: "함께 엮어 갈 내일을 끌어당길 테니까"
                },
                d: 154.9
            },
            {
                t: "itsuka kitto tadoritsukeru yo\nいつかきっと辿(たど)り着(つ)けるよ",
                tr: {
                    en: "Someday, surely, we'll make it there",
                    ch: "总有一天，我们一定能抵达",
                    ko: "언젠가는 반드시 도달할 수 있어"
                },
                d: 158.0
            },
            {
                t: "sei mo shi mo 「Black and red bullet」\n生(せい)も死(し)も 「Black and red bullet」",
                tr: {
                    en: "Both life and death 「Black and red bullet」",
                    ch: "无论生或死 「Black and red bullet」",
                    ko: "삶도 죽음도 「Black and red bullet」"
                },
                d: 161.4
            },
            {
                t: "koeta sono saki ni\n超(こ)えたその先(さき)に",
                tr: {
                    en: "Beyond what we've overcome",
                    ch: "在跨越一切之后",
                    ko: "그것을 넘어선 저편에"
                },
                d: 164.5
            },
            {
                t: "akaku sunda hitomi wa yagate\n赤(あか)く澄(す)んだ瞳(ひとみ)はやがて",
                tr: {
                    en: "Those clear red eyes will eventually",
                    ch: "那双清澈赤红的眼眸终将",
                    ko: "붉고 맑은 눈동자는 이윽고"
                },
                d: 192.2
            },
            {
                t: "toraete yuku mujou no yami wo\n捉(とら)えていく無(む)情(じょう)の闇(やみ)を",
                tr: {
                    en: "Gradually capture the merciless darkness",
                    ch: "逐渐捕捉那无情的黑暗",
                    ko: "무정한 어둠을 붙잡아 가"
                },
                d: 195.2
            },
            {
                t: "dakara boku wa tonari ni iru yo\nだから僕(ぼく)は隣(となり)にいるよ",
                tr: {
                    en: "That's why I'll be right beside you",
                    ch: "所以我会一直陪在你身边",
                    ko: "그러니 나는 네 곁에 있을게"
                },
                d: 198.2
            },
            {
                t: "itsu no hi mo\nいつの日(ひ)も",
                tr: {
                    en: "Forever, every day",
                    ch: "无论何时",
                    ko: "언제나"
                },
                d: 201.6
            },
            {
                t: "kizudarake no kokoro moyashite\n傷(きず)だらけの心(こころ)燃(も)やして",
                tr: {
                    en: "Setting my wounded heart ablaze",
                    ch: "让伤痕累累的心燃烧起来",
                    ko: "상처투성이인 마음을 불태우며"
                },
                d: 204.5
            },
            {
                t: "kimi to asu wo kiri hirakitai\n君(きみ)と明日(あす)を切(き)り開(ひら)きたい",
                tr: {
                    en: "I want to carve out tomorrow with you",
                    ch: "我想与你一起开创明天",
                    ko: "너와 함께 내일을 개척하고 싶어"
                },
                d: 207.5
            },
            {
                t: "kono omoi ni subete wo komete\nこの思(おも)いに全(すべ)てを込(こ)めて",
                tr: {
                    en: "Putting everything into these feelings",
                    ch: "将一切倾注于这份心意",
                    ko: "이 마음에 모든 것을 담아서"
                },
                d: 210.7
            },
            {
                t: "tsuranukou\n貫(つらぬ)こう",
                tr: {
                    en: "Let's see it through",
                    ch: "贯彻到底吧",
                    ko: "끝까지 관철하자"
                },
                d: 214.0
            },
            {
                t: "akaku moeru sono manazashi ni\n赤(あか)く燃(も)えるその眼差(まなざ)しに",
                tr: {
                    en: "In those eyes burning red",
                    ch: "在那双赤红燃烧的眼眸中",
                    ko: "붉게 타오르는 그 눈빛에"
                },
                d: 217.0
            },
            {
                t: "atsuku hibiku inochi no kodou\n熱(あつ)く響(ひび)く命(いのち)の鼓(こ)動(どう)",
                tr: {
                    en: "The heartbeat of life echoes passionately",
                    ch: "生命的心跳炽热地回响",
                    ko: "뜨겁게 울려 퍼지는 생명의 고동"
                },
                d: 219.9
            },
            {
                t: "tsuyoku fukaku tsuranuite yuku\n強(つよ)く深(ふか)く貫(つらぬ)いていく",
                tr: {
                    en: "Piercing through, strong and deep",
                    ch: "强而有力地深深贯穿",
                    ko: "강하고 깊게 꿰뚫고 나아가"
                },
                d: 223.0
            },
            {
                t: "shinjitsu wo 「Black and red bullet」\n真実(しんじつ)を 「Black and red bullet」",
                tr: {
                    en: "The truth 「Black and red bullet」",
                    ch: "真实 「Black and red bullet」",
                    ko: "진실을 「Black and red bullet」"
                },
                d: 226.4
            },
            {
                t: "kizudarake no kokoro wo daite\n傷(きず)だらけの心(こころ)を抱(だ)いて",
                tr: {
                    en: "Embracing my wounded heart",
                    ch: "怀抱着伤痕累累的心",
                    ko: "상처투성이인 마음을 끌어안고"
                },
                d: 229.2
            },
            {
                t: "tsumugu asu wo hikiyoseru kara\n紡(つむ)ぐ明日(あす)を引(ひ)き寄(よ)せるから",
                tr: {
                    en: "Because I will draw the future we weave closer",
                    ch: "因为我会将编织出的明天拉近",
                    ko: "함께 엮어 갈 내일을 끌어당길 테니까"
                },
                d: 232.4
            },
            {
                t: "kono karada ni subete wo komete\nこの躰(からだ)に全(すべ)てを込(こ)めて",
                tr: {
                    en: "Putting everything into this body",
                    ch: "将一切倾注于这具身体",
                    ko: "이 몸에 모든 것을 담아서"
                },
                d: 235.4
            },
            {
                t: "tatakau yo 「Black and red bullet」\n闘(たたか)うよ 「Black and red bullet」",
                tr: {
                    en: "I will fight 「Black and red bullet」",
                    ch: "我会战斗 「Black and red bullet」",
                    ko: "싸울 거야 「Black and red bullet」"
                },
                d: 238.7
            },
            {
                t: "kibou wo shinjite\n希(き)望(ぼう)を信(しん)じて",
                tr: {
                    en: "Believing in hope",
                    ch: "相信希望",
                    ko: "희망을 믿으며"
                },
                d: 241.9
            }
		]
	},
    lyric_alive: {
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "juu wo motsu shounen sakebu\n銃(じゅう)を持(も)つ少年(しょうねん)叫(さけ)ぶ",
                tr: {
                    en: "A boy holding a gun cries out",
                    ch: "手持枪支的少年呐喊着",
                    ko: "총을 든 소년이 외쳐"
                },
                d: 15.6
            },
            {
                t: "No way, No way, No way, Leave me alone",
                translationMode: "en",
                tr: {
                    ja: "ありえない、ありえない、ありえない、放っておいて",
                    ch: "不可能，不可能，不可能，别管我",
                    ko: "말도 안 돼, 말도 안 돼, 말도 안 돼, 날 내버려 둬"
                },
                d: 18.8
            },
            {
                t: "sotto dakishimete tsubuyaku\nそっと抱(だ)きしめて呟(つぶや)く",
                tr: {
                    en: "Gently holding me close, you whisper",
                    ch: "轻轻拥抱着，低声呢喃",
                    ko: "살며시 끌어안고 속삭여"
                },
                d: 23.0
            },
            {
                t: "No need to worry, Baby...",
                translationMode: "en",
                tr: {
                    ja: "心配しなくていいよ、ベイビー...",
                    ch: "不用担心，宝贝……",
                    ko: "걱정할 필요 없어, 자기야..."
                },
                d: 26.0
            },
            {
                t: "moeru sora yakeru machi\n燃(も)える空(そら)焼(や)けるまち",
                tr: {
                    en: "The sky burns, the town is scorched",
                    ch: "天空燃烧，城镇被烈火吞噬",
                    ko: "하늘은 불타고 거리는 타들어 가"
                },
                d: 29.9
            },
            {
                t: "We don't know 'why'",
                translationMode: "en",
                tr: {
                    ja: "私たちには「なぜ」なのか分からない",
                    ch: "我们不知道「为什么」",
                    ko: "우리는 '왜'인지 알지 못해"
                },
                d: 33.2
            },
            {
                t: "yousha naku tsubusareteku My heart\n容赦(ようしゃ)なく潰(つぶ)されてく My heart",
                tr: {
                    en: "My heart is being mercilessly crushed",
                    ch: "我的心正被无情地碾碎",
                    ko: "내 마음은 가차 없이 짓밟혀 가"
                },
                d: 37.0
            },
            {
                t: "Always my wish is only one, 'just want to see your smile'",
                translationMode: "en",
                tr: {
                    ja: "私の願いはいつもただ一つ、「あなたの笑顔が見たい」",
                    ch: "我一直只有一个愿望：「只想看见你的笑容」",
                    ko: "내 소원은 언제나 단 하나, '그저 네 미소를 보고 싶어'"
                },
                d: 43.9
            },
            {
                t: "Just do it! Go there to be alive",
                translationMode: "en",
                tr: {
                    ja: "やるんだ！生きるためにそこへ行け",
                    ch: "放手去做！为了活下去，前往那里",
                    ko: "해내는 거야! 살아남기 위해 그곳으로 가"
                },
                d: 57.6
            },
            {
                t: "fujouri na kanashimi wo koete yuke\n不(ふ)条(じょう)理(り)な悲(かな)しみを越(こ)えてゆけ",
                tr: {
                    en: "Rise above this senseless sorrow",
                    ch: "跨越这毫无道理的悲伤吧",
                    ko: "이 부조리한 슬픔을 넘어 나아가"
                },
                d: 61.2
            },
            {
                t: "kotae wo motomete\n答(こた)えを求(もと)めて",
                tr: {
                    en: "Searching for an answer",
                    ch: "寻求答案",
                    ko: "답을 찾아서"
                },
                d: 67.8
            },
            {
                t: "Just do it! Go there to be alive",
                translationMode: "en",
                tr: {
                    ja: "やるんだ！生きるためにそこへ行け",
                    ch: "放手去做！为了活下去，前往那里",
                    ko: "해내는 거야! 살아남기 위해 그곳으로 가"
                },
                d: 71.5
            },
            {
                t: "arehateta daichi ni saku hana wa\n荒(あ)れ果(は)てた大(だい)地(ち)に咲(さ)く花(はな)は",
                tr: {
                    en: "The flowers blooming on the desolate land",
                    ch: "在荒芜大地上绽放的花朵",
                    ko: "황폐해진 대지에 피어난 꽃은"
                },
                d: 75.3
            },
            {
                t: "kimi darou ka\n君(きみ)だろうか",
                tr: {
                    en: "Could it be you?",
                    ch: "会是你吗？",
                    ko: "너일까?"
                },
                d: 81.6
            },
            {
                t: "boku darou ka\n僕(ぼく)だろうか",
                tr: {
                    en: "Could it be me?",
                    ch: "会是我吗？",
                    ko: "나일까?"
                },
                d: 85.1
            },
            {
                t: "Stop killing now! C'mon! That's enough!",
                translationMode: "en",
                tr: {
                    ja: "もう殺すのはやめて！お願い！もう十分だ！",
                    ch: "现在停止杀戮！拜托！够了！",
                    ko: "이제 그만 죽여! 제발! 이걸로 충분하잖아!"
                },
                d: 86.6
            },
            {
                t: "Why don't you see the flowers with her smile?",
                translationMode: "en",
                tr: {
                    ja: "彼女の笑顔とともに花を見てみないか？",
                    ch: "为何不看看那些花，欣赏她的笑容呢？",
                    ko: "그녀의 미소와 함께 꽃을 바라보는 건 어때?"
                },
                d: 89.8
            },
            {
                t: "Gotta stop killing now! C'mon! That's enough!",
                translationMode: "en",
                tr: {
                    ja: "もう殺すのはやめなきゃ！さあ！もう十分だ！",
                    ch: "必须停止杀戮了！拜托！够了！",
                    ko: "이제 살육을 멈춰야 해! 제발! 이제 충분해!"
                },
                d: 93.3
            },
            {
                t: "Why don't you see the flowers with her smile? Ah ah",
                translationMode: "en",
                tr: {
                    ja: "彼女の笑顔とともに花を見てみないか？ああ、ああ",
                    ch: "为何不看看那些花，欣赏她的笑容呢？啊啊",
                    ko: "그녀의 미소와 함께 꽃을 바라보는 건 어때? 아아"
                },
                d: 96.9
            },
            {
                t: "pan wo motsu shoujo hohoemu\nパンを持(も)つ少(しょう)女(じょ)微(ほほ)笑(え)む",
                tr: {
                    en: "A girl holding bread smiles",
                    ch: "手拿面包的少女微笑着",
                    ko: "빵을 든 소녀가 미소 지어"
                },
                d: 100.9
            },
            {
                t: "Okay, Okay, Okay, How can I say...",
                translationMode: "en",
                tr: {
                    ja: "そう、そう、そう、何と言えばいいんだろう……",
                    ch: "好吧，好吧，好吧，我该怎么说呢……",
                    ko: "그래, 그래, 그래, 뭐라고 말해야 할까..."
                },
                d: 104.3
            },
            {
                t: "kitsuku kuchibiru kamishimete\nきつく唇(くちびる)噛(か)みしめて",
                tr: {
                    en: "Clenching my lips tightly",
                    ch: "紧紧咬住嘴唇",
                    ko: "입술을 세게 깨물며"
                },
                d: 108.0
            },
            {
                t: "No need to change, Baby",
                translationMode: "en",
                tr: {
                    ja: "変わる必要なんてないよ、ベイビー",
                    ch: "你不需要改变，宝贝",
                    ko: "변할 필요 없어, 자기야"
                },
                d: 111.3
            },
            {
                t: "ubaiau sono hate de\n奪(うば)い合(あ)うその果(は)てで",
                tr: {
                    en: "At the end of this struggle to take from one another",
                    ch: "在这场相互争夺的尽头",
                    ko: "서로 빼앗으려 다투는 그 끝에서"
                },
                d: 115.3
            },
            {
                t: "Will we get the love?",
                translationMode: "en",
                tr: {
                    ja: "私たちは愛を手に入れられるのだろうか？",
                    ch: "我们能得到爱吗？",
                    ko: "우리는 사랑을 얻을 수 있을까?"
                },
                d: 118.5
            },
            {
                t: "rojikku ni kowasareteku My mind\nロジックに壊(こわ)されてく My mind",
                tr: {
                    en: "My mind is being broken by logic",
                    ch: "我的思绪正被逻辑摧毁",
                    ko: "내 마음은 논리에 의해 무너져 가"
                },
                d: 122.3
            },
            {
                t: "Always my wish is only one, 'just want to save your dream'",
                translationMode: "en",
                tr: {
                    ja: "私の願いはいつもただ一つ、「あなたの夢を守りたい」",
                    ch: "我一直只有一个愿望：「只想守护你的梦想」",
                    ko: "내 소원은 언제나 단 하나, '그저 네 꿈을 지켜 주고 싶어'"
                },
                d: 129.2
            },
            {
                t: "todoke kono negai yo\n届(とど)けこの願(ねが)いよ",
                tr: {
                    en: "May this wish reach you",
                    ch: "愿这份心愿传达给你",
                    ko: "이 소원이 닿기를"
                },
                d: 142.8
            },
            {
                t: "tachikirenai kanashimi wo koete yuke\n断(た)ち切(き)れない悲(かな)しみを越(こ)えてゆけ",
                tr: {
                    en: "Rise above the sorrow you cannot sever",
                    ch: "跨越那无法斩断的悲伤吧",
                    ko: "끊어 낼 수 없는 슬픔을 넘어 나아가"
                },
                d: 146.4
            },
            {
                t: "kotae wo motomete\n答(こた)えを求(もと)めて",
                tr: {
                    en: "Searching for an answer",
                    ch: "寻求答案",
                    ko: "답을 찾아서"
                },
                d: 152.8
            },
            {
                t: "ano hi saita hana wa\nあの咲(さ)いた花(はな)は",
                tr: {
                    en: "That flower which bloomed that day",
                    ch: "那天绽放的花朵",
                    ko: "그날 피어났던 꽃은"
                },
                d: 156.8
            },
            {
                t: "dare no 'yume' 'kibou' datta no darou\n誰(だれ)の'夢(ゆめ)' '希(き)望(ぼう)'だったのだろう",
                tr: {
                    en: "Whose 'dream' and 'hope' could they have been?",
                    ch: "那究竟是谁的「梦想」与「希望」呢？",
                    ko: "누구의 '꿈'과 '희망'이었던 걸까?"
                },
                d: 160.3
            },
            {
                t: "kimi darou ka\n君(きみ)だろうか",
                tr: {
                    en: "Could it be you?",
                    ch: "会是你吗？",
                    ko: "너일까?"
                },
                d: 166.8
            },
            {
                t: "boku darou ka\n僕(ぼく)だろうか",
                tr: {
                    en: "Could it be me?",
                    ch: "会是我吗？",
                    ko: "나일까?"
                },
                d: 170.0
            },
            {
                t: "Just do it! Go there to be alive",
                translationMode: "en",
                tr: {
                    ja: "やるんだ！生きるためにそこへ行け",
                    ch: "放手去做！为了活下去，前往那里",
                    ko: "해내는 거야! 살아남기 위해 그곳으로 가"
                },
                d: 201.5
            },
            {
                t: "fujouri na kanashimi wo koete yuke\n不(ふ)条(じょう)理(り)な悲(かな)しみを越(こ)えてゆけ",
                tr: {
                    en: "Rise above this senseless sorrow",
                    ch: "跨越这毫无道理的悲伤吧",
                    ko: "이 부조리한 슬픔을 넘어 나아가"
                },
                d: 205.0
            },
            {
                t: "kotae wo motomete\n答(こた)えを求(もと)めて",
                tr: {
                    en: "Searching for an answer",
                    ch: "寻求答案",
                    ko: "답을 찾아서"
                },
                d: 211.7
            },
            {
                t: "Just do it! Go there to be alive",
                translationMode: "en",
                tr: {
                    ja: "やるんだ！生きるためにそこへ行け",
                    ch: "放手去做！为了活下去，前往那里",
                    ko: "해내는 거야! 살아남기 위해 그곳으로 가"
                },
                d: 215.7
            },
            {
                t: "arehateta daichi ni saku hana wa\n荒(あ)れ果(は)てた大(だい)地(ち)に咲(さ)く花(はな)は",
                tr: {
                    en: "The flowers blooming on the desolate land",
                    ch: "在荒芜大地上绽放的花朵",
                    ko: "황폐해진 대지에 피어난 꽃은"
                },
                d: 219.2
            },
            {
                t: "kimi darou ka\n君(きみ)だろうか",
                tr: {
                    en: "Could it be you?",
                    ch: "会是你吗？",
                    ko: "너일까?"
                },
                d: 225.5
            },
            {
                t: "boku darou ka\n僕(ぼく)だろうか",
                tr: {
                    en: "Could it be me?",
                    ch: "会是我吗？",
                    ko: "나일까?"
                },
                d: 229.0
            },
            {
                t: "Stop killing now! C'mon! That's enough!",
                translationMode: "en",
                tr: {
                    ja: "もう殺すのはやめて！お願い！もう十分だ！",
                    ch: "现在停止杀戮！拜托！够了！",
                    ko: "이제 그만 죽여! 제발! 이걸로 충분하잖아!"
                },
                d: 230.7
            },
            {
                t: "Why don't you see the flowers with her smile?",
                translationMode: "en",
                tr: {
                    ja: "彼女の笑顔とともに花を見てみないか？",
                    ch: "为何不看看那些花，欣赏她的笑容呢？",
                    ko: "그녀의 미소와 함께 꽃을 바라보는 건 어때?"
                },
                d: 233.8
            },
            {
                t: "Gotta stop killing now! C'mon! That's enough!",
                translationMode: "en",
                tr: {
                    ja: "もう殺すのはやめなきゃ！さあ！もう十分だ！",
                    ch: "必须停止杀戮了！拜托！够了！",
                    ko: "이제 살육을 멈춰야 해! 제발! 이제 충분해!"
                },
                d: 237.4
            },
            {
                t: "Why don't you see the flowers with her smile? Ah ah",
                translationMode: "en",
                tr: {
                    ja: "彼女の笑顔とともに花を見てみないか？ああ、ああ",
                    ch: "为何不看看那些花，欣赏她的笑容呢？啊啊",
                    ko: "그녀의 미소와 함께 꽃을 바라보는 건 어때? 아아"
                },
                d: 241.0
            },
            {
                t: "Stop killing now C'mon That's enough",
                translationMode: "en",
                tr: {
                    ja: "もう殺すのはやめて、さあ、もう十分だ",
                    ch: "停止杀戮吧，拜托，已经够了",
                    ko: "이제 그만 죽여, 제발, 이걸로 충분해"
                },
                d: 244.8
            },
            {
                t: "Why don't you see the flowers with her smile?",
                translationMode: "en",
                tr: {
                    ja: "彼女の笑顔とともに花を見てみないか？",
                    ch: "为何不看看那些花，欣赏她的笑容呢？",
                    ko: "그녀의 미소와 함께 꽃을 바라보는 건 어때?"
                },
                d: 248.0
            },
            {
                t: "Gotta stop killing now C'mon That's enough",
                translationMode: "en",
                tr: {
                    ja: "もう殺すのはやめなきゃ、さあ、もう十分だ",
                    ch: "必须停止杀戮了，拜托，已经够了",
                    ko: "이제 살육을 멈춰야 해, 제발, 이제 충분해"
                },
                d: 251.6
            },
            {
                t: "Why don't you see the flowers with her smile? Ah ah",
                translationMode: "en",
                tr: {
                    ja: "彼女の笑顔とともに花を見てみないか？ああ、ああ",
                    ch: "为何不看看那些花，欣赏她的笑容呢？啊啊",
                    ko: "그녀의 미소와 함께 꽃을 바라보는 건 어때? 아아"
                },
                d: 255.1
            }
		]
	},
    lyric_reawaker: {
		message: "♪ MUSIC [ LiSA : ReawakeR(feat. Felix of Stray Kids) ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "sou marude shun wo sugi chikara no you ni\nそう まるで旬(しゅん)を過(す)ぎチカラのように",
                tr: {
                    en: "Just like strength that has passed its prime",
                    ch: "就像已经过了巅峰时期的力量",
                    ko: "마치 한창때가 지나 버린 힘처럼"
                },
                d: 7.3
            },
            {
                t: "Rotten to the core deeper mata hitotsu\nRotten to the core deeper また一(ひと)つ",
                tr: {
                    en: "Rotten to the core, deeper, once again",
                    ch: "腐烂至骨髓，更加深沉，又一次",
                    ko: "속속들이 썩어 들어가, 더욱 깊이, 또 하나"
                },
                d: 11.0
            },
            {
                t: "Demo I have reawakened for revenge\nでも I have reawakened for revenge",
                tr: {
                    en: "But I have reawakened for revenge",
                    ch: "但是，我为了复仇而再次觉醒",
                    ko: "하지만 나는 복수를 위해 다시 깨어났어"
                },
                d: 14.3
            },
            {
                t: "kono fuzaketa ruuru ni datte\nこのふざけたルールにだって",
                tr: {
                    en: "Even against these ridiculous rules",
                    ch: "即使面对这荒唐的规则",
                    ko: "이 엉터리 같은 규칙에조차"
                },
                d: 18.5
            },
            {
                t: "They chew up and spit you out",
                translationMode: "en",
                tr: {
                    ja: "彼らは君を噛み砕いて吐き捨てる",
                    ch: "他们将你嚼碎后再吐出来",
                    ko: "그들은 너를 씹어 삼킨 뒤 내뱉어 버려"
                },
                d: 22.5
            },
            {
                t: "Statue will leave a body count",
                translationMode: "en",
                tr: {
                    ja: "像は多くの死者を残すだろう",
                    ch: "雕像将留下大量死者",
                    ko: "동상은 수많은 희생자를 남길 거야"
                },
                d: 24.1
            },
            {
                t: "aonisai no katsubou to shousou\n青(あお)二(に)才(さい)の渇望(かつぼう)と焦(しょう)燥(そう)",
                tr: {
                    en: "The yearning and impatience of an inexperienced youth",
                    ch: "乳臭未干之人的渴望与焦躁",
                    ko: "풋내기의 갈망과 초조함"
                },
                d: 26.0
            },
            {
                t: "yami ni nijimu ano hi no shouzou\n闇(やみ)に滲(にじ)むあの日(ひ)の肖(しょう)像(ぞう)",
                tr: {
                    en: "The portrait of that day, blurred into darkness",
                    ch: "那一天的肖像，渐渐渗入黑暗",
                    ko: "어둠 속에 번져 가는 그날의 초상"
                },
                d: 28.0
            },
            {
                t: "I give back the light",
                translationMode: "en",
                tr: {
                    ja: "光を返す",
                    ch: "我将光芒归还",
                    ko: "빛을 되돌려 줄게"
                },
                d: 29.9
            },
            {
                t: "It give me what I please",
                translationMode: "en",
                tr: {
                    ja: "それは私の望むものを与えてくれる",
                    ch: "它会给予我想要的一切",
                    ko: "그것은 내가 원하는 것을 내게 줘"
                },
                d: 31.8
            },
            {
                t: "gyugesu no yubiwa wo\nギュゲスの指(ゆび)輪(わ)を",
                tr: {
                    en: "The Ring of Gyges",
                    ch: "古戈斯之戒",
                    ko: "기게스의 반지를"
                },
                d: 33.7
            },
            {
                t: "Cause I'm back in this game",
                translationMode: "en",
                tr: {
                    ja: "だって私はこのゲームに戻ってきたから",
                    ch: "因为我已经重返这场游戏",
                    ko: "난 이 게임에 다시 돌아왔으니까"
                },
                d: 35.8
            },
            {
                t: "So let's go",
                translationMode: "en",
                tr: {
                    ja: "さあ、行こう",
                    ch: "那么，出发吧",
                    ko: "자, 가자"
                },
                d: 37.7
            },
            {
                t: "ataerareta shinario ijou\n与(あた)えられたシナリオ以(い)上(じょう)",
                tr: {
                    en: "Beyond the scenario given to us",
                    ch: "超越被赋予的剧本",
                    ko: "주어진 시나리오 그 이상으로"
                },
                d: 39.7
            },
            {
                t: "Cause I'm back in this game",
                translationMode: "en",
                tr: {
                    ja: "だって私はこのゲームに戻ってきたから",
                    ch: "因为我已经重返这场游戏",
                    ko: "난 이 게임에 다시 돌아왔으니까"
                },
                d: 43.3
            },
            {
                t: "We can survive",
                translationMode: "en",
                tr: {
                    ja: "私たちは生き残れる",
                    ch: "我们能够生存下去",
                    ko: "우리는 살아남을 수 있어"
                },
                d: 45.2
            },
            {
                t: "mogaki togisumashita Hunter's pride\nもがき研(と)ぎ澄(す)ました Hunter's pride",
                tr: {
                    en: "A Hunter's pride, sharpened through struggle",
                    ch: "在挣扎中磨砺至锋芒毕露的猎人骄傲",
                    ko: "몸부림치며 날카롭게 갈고닦은 사냥꾼의 긍지"
                },
                d: 47.1
            },
            {
                t: "The pain inside us",
                translationMode: "en",
                tr: {
                    ja: "私たちの内にある痛み",
                    ch: "我们内心深处的痛苦",
                    ko: "우리 안에 있는 고통"
                },
                d: 50.7
            },
            {
                t: "Should never go away",
                translationMode: "en",
                tr: {
                    ja: "決して消えてはならない",
                    ch: "绝不应该消失",
                    ko: "결코 사라져서는 안 돼"
                },
                d: 54.4
            },
            {
                t: "zatsunen de Silence\n雑念(ざつねん)で Silence",
                tr: {
                    en: "Silence filled with distractions",
                    ch: "被杂念充斥的沉默",
                    ko: "잡념으로 가득 찬 침묵"
                },
                d: 58.0
            },
            {
                t: "tsuzurenai doukasen\n綴(つづ)れない導(どう)火(か)線(せん)",
                tr: {
                    en: "A fuse that cannot be pieced together",
                    ch: "无法连接起来的导火线",
                    ko: "이어 붙일 수 없는 도화선"
                },
                d: 62.0
            },
            {
                t: "Cause I gotta bring ya back to the fold",
                translationMode: "en",
                tr: {
                    ja: "だって君を仲間のもとへ連れ戻さなきゃ",
                    ch: "因为我必须把你带回我们的阵营",
                    ko: "널 다시 우리 편으로 데려와야 하니까"
                },
                d: 68.9
            },
            {
                t: "On the money, I be crackin' the code",
                translationMode: "en",
                tr: {
                    ja: "狙い通りに、俺は暗号を解き明かす",
                    ch: "正中目标，我正在破解密码",
                    ko: "정확하게, 난 암호를 풀어내고 있어"
                },
                d: 70.5
            },
            {
                t: "But I better get a grip",
                translationMode: "en",
                tr: {
                    ja: "でも、しっかりしなければ",
                    ch: "但我最好还是稳住自己",
                    ko: "하지만 정신을 똑바로 차려야겠어"
                },
                d: 72.4
            },
            {
                t: "If I slip, if I trip, if I drop in the hole in the road",
                translationMode: "en",
                tr: {
                    ja: "もし足を滑らせ、つまずき、道の穴に落ちてしまったら",
                    ch: "如果我滑倒、绊倒，掉进路上的坑洞里",
                    ko: "미끄러지고, 넘어지고, 길 위의 구덩이에 빠진다면"
                },
                d: 73.7
            },
            {
                t: "But they never give a doggy a bone",
                translationMode: "en",
                tr: {
                    ja: "でも奴らは犬に骨一本さえ与えない",
                    ch: "但他们连一根骨头都不肯施舍给狗",
                    ko: "하지만 그들은 개에게 뼈다귀 하나조차 주지 않아"
                },
                d: 76.3
            },
            {
                t: "It's unlockable, a crown or a throne",
                translationMode: "en",
                tr: {
                    ja: "それは解放できる、王冠か王座か",
                    ch: "它可以被解锁，是王冠还是王座",
                    ko: "그것은 해금할 수 있어, 왕관인가 왕좌인가"
                },
                d: 78.1
            },
            {
                t: "But the gladiator's back",
                translationMode: "en",
                tr: {
                    ja: "だが剣闘士が戻ってきた",
                    ch: "但角斗士已经归来",
                    ko: "하지만 검투사가 돌아왔어"
                },
                d: 80.2
            },
            {
                t: "Gonna mount the attack with my shadowy army in tow",
                translationMode: "en",
                tr: {
                    ja: "闇の軍勢を引き連れて攻撃を仕掛ける",
                    ch: "我将率领暗影军团发动攻击",
                    ko: "그림자 군대를 이끌고 공격을 개시할 거야"
                },
                d: 81.2
            },
            {
                t: "They chew up and spit you out",
                translationMode: "en",
                tr: {
                    ja: "彼らは君を噛み砕いて吐き捨てる",
                    ch: "他们将你嚼碎后再吐出来",
                    ko: "그들은 너를 씹어 삼킨 뒤 내뱉어 버려"
                },
                d: 83.6
            },
            {
                t: "Statue will leave a body count",
                translationMode: "en",
                tr: {
                    ja: "像は多くの死者を残すだろう",
                    ch: "雕像将留下大量死者",
                    ko: "동상은 수많은 희생자를 남길 거야"
                },
                d: 85.6
            },
            {
                t: "aonisai no katsubou to shousou\n青(あお)二(に)才(さい)の渇望(かつぼう)と焦(しょう)燥(そう)",
                tr: {
                    en: "The yearning and impatience of an inexperienced youth",
                    ch: "乳臭未干之人的渴望与焦躁",
                    ko: "풋내기의 갈망과 초조함"
                },
                d: 87.4
            },
            {
                t: "yami ni nijimu ano hi no shouzou\n闇(やみ)に滲(にじ)むあの日(ひ)の肖(しょう)像(ぞう)",
                tr: {
                    en: "The portrait of that day, blurred into darkness",
                    ch: "那一天的肖像，渐渐渗入黑暗",
                    ko: "어둠 속에 번져 가는 그날의 초상"
                },
                d: 89.5
            },
            {
                t: "tsuyosa moteamasu\n強(つよ)さ持(も)て余(あま)す",
                tr: {
                    en: "Unable to handle one's own strength",
                    ch: "强大到无法驾驭自身的力量",
                    ko: "자신의 힘을 주체하지 못해"
                },
                d: 91.1
            },
            {
                t: "shinen ni mukai kazasu\n深淵(しんえん)に向(む)かい 翳(かざ)す",
                tr: {
                    en: "Holding it aloft toward the abyss",
                    ch: "朝着深渊高高举起",
                    ko: "심연을 향해 높이 치켜들어"
                },
                d: 93.1
            },
            {
                t: "gyugesu no yubiwa wo\nギュゲスの指(ゆび)輪(わ)を",
                tr: {
                    en: "The Ring of Gyges",
                    ch: "古戈斯之戒",
                    ko: "기게스의 반지를"
                },
                d: 94.9
            },
            {
                t: "Cause I'm back in this game",
                translationMode: "en",
                tr: {
                    ja: "だって私はこのゲームに戻ってきたから",
                    ch: "因为我已经重返这场游戏",
                    ko: "난 이 게임에 다시 돌아왔으니까"
                },
                d: 97.4
            },
            {
                t: "So let's go",
                translationMode: "en",
                tr: {
                    ja: "さあ、行こう",
                    ch: "那么，出发吧",
                    ko: "자, 가자"
                },
                d: 99.1
            },
            {
                t: "Arise heizen utau zanzou no kizu\nArise 平然(へいぜん)謳(うた)う残像(ざんぞう)の傷(きず)",
                tr: {
                    en: "Arise, the wound of an illusion singing calmly",
                    ch: "觉醒吧，平静吟唱的残像之伤",
                    ko: "일어나라, 태연히 노래하는 잔상의 상처"
                },
                d: 100.8
            },
            {
                t: "Cause I'm back in this game",
                translationMode: "en",
                tr: {
                    ja: "だって私はこのゲームに戻ってきたから",
                    ch: "因为我已经重返这场游戏",
                    ko: "난 이 게임에 다시 돌아왔으니까"
                },
                d: 104.7
            },
            {
                t: "We can survive",
                translationMode: "en",
                tr: {
                    ja: "私たちは生き残れる",
                    ch: "我们能够生存下去",
                    ko: "우리는 살아남을 수 있어"
                },
                d: 106.5
            },
            {
                t: "wakachi kaimami mieta Ranker's high\n分(わ)かち垣(かい)間見(まみ)えた Ranker's high",
                tr: {
                    en: "A glimpse of the Ranker's high, shared between us",
                    ch: "窥见了彼此共享的顶尖者境界",
                    ko: "함께 나누며 엿본 랭커의 정점"
                },
                d: 108.2
            },
            {
                t: "The pain inside us",
                translationMode: "en",
                tr: {
                    ja: "私たちの内にある痛み",
                    ch: "我们内心深处的痛苦",
                    ko: "우리 안에 있는 고통"
                },
                d: 112.1
            },
            {
                t: "Should never go away",
                translationMode: "en",
                tr: {
                    ja: "決して消えてはならない",
                    ch: "绝不应该消失",
                    ko: "결코 사라져서는 안 돼"
                },
                d: 115.7
            },
            {
                t: "hitsuzen to Speechless\n必然(ひつぜん)とSpeechless",
                tr: {
                    en: "Inevitability and speechlessness",
                    ch: "必然与无言",
                    ko: "필연과 말문이 막힌 침묵"
                },
                d: 119.3
            },
            {
                t: "kuzureochi yuku hate\n崩(くず)れ落(お)ちゆく果(は)て",
                tr: {
                    en: "The end where everything crumbles away",
                    ch: "一切崩塌坠落的尽头",
                    ko: "무너져 내리는 끝자락"
                },
                d: 123.3
            },
            {
                t: "kono shisutemu ikinuku mo korosu mo\nこのシステム 生(い)き抜(ぬ)くも殺(ころ)すも",
                tr: {
                    en: "In this system, whether you survive or kill",
                    ch: "在这个系统中，无论是生存还是杀戮",
                    ko: "이 시스템에서 살아남을지 죽일지는"
                },
                d: 134.4
            },
            {
                t: "hyouriittai jibun shidai no tojou\n表(ひょう)裏(り)一体(いったい) 自(じ)分(ぶん)次(し)第(だい)の途(と)上(じょう)",
                tr: {
                    en: "Two sides of the same coin, a path determined by oneself",
                    ch: "表里一体，前路取决于自己",
                    ko: "동전의 양면처럼, 모든 것은 자신에게 달린 여정"
                },
                d: 138.2
            },
            {
                t: "Cause I'm back in this game",
                translationMode: "en",
                tr: {
                    ja: "だって私はこのゲームに戻ってきたから",
                    ch: "因为我已经重返这场游戏",
                    ko: "난 이 게임에 다시 돌아왔으니까"
                },
                d: 141.7
            },
            {
                t: "I'm so alive",
                translationMode: "en",
                tr: {
                    ja: "私はこんなにも生きている",
                    ch: "我如此鲜活地活着",
                    ko: "나는 이렇게 살아 있어"
                },
                d: 143.8
            },
            {
                t: "akogare kaki tsudzukeru Top of the world\n憧(あこが)れ描(えが)き続(つづ)ける Top of the world",
                tr: {
                    en: "Keep drawing the dream I long for, the top of the world",
                    ch: "继续描绘心中的憧憬，登上世界之巅",
                    ko: "동경하는 꿈을 계속 그려 나가, 세상의 정상으로"
                },
                d: 145.7
            },
            {
                t: "Cause I'm back in this game",
                translationMode: "en",
                tr: {
                    ja: "だって私はこのゲームに戻ってきたから",
                    ch: "因为我已经重返这场游戏",
                    ko: "난 이 게임에 다시 돌아왔으니까"
                },
                d: 149.2
            },
            {
                t: "So let's go",
                translationMode: "en",
                tr: {
                    ja: "さあ、行こう",
                    ch: "那么，出发吧",
                    ko: "자, 가자"
                },
                d: 151.2
            },
            {
                t: "ataerareta shinario ijou\n与(あた)えられたシナリオ以(い)上(じょう)",
                tr: {
                    en: "Beyond the scenario given to us",
                    ch: "超越被赋予的剧本",
                    ko: "주어진 시나리오 그 이상으로"
                },
                d: 152.9
            },
            {
                t: "Cause I'm back in this game",
                translationMode: "en",
                tr: {
                    ja: "だって私はこのゲームに戻ってきたから",
                    ch: "因为我已经重返这场游戏",
                    ko: "난 이 게임에 다시 돌아왔으니까"
                },
                d: 156.7
            },
            {
                t: "We can survive",
                translationMode: "en",
                tr: {
                    ja: "私たちは生き残れる",
                    ch: "我们能够生存下去",
                    ko: "우리는 살아남을 수 있어"
                },
                d: 158.6
            },
            {
                t: "mogaki togisumashita Hunter's pride\nもがき研(と)ぎ澄(す)ました Hunter's pride",
                tr: {
                    en: "A Hunter's pride, sharpened through struggle",
                    ch: "在挣扎中磨砺至锋芒毕露的猎人骄傲",
                    ko: "몸부림치며 날카롭게 갈고닦은 사냥꾼의 긍지"
                },
                d: 160.3
            },
            {
                t: "The pain inside us",
                translationMode: "en",
                tr: {
                    ja: "私たちの内にある痛み",
                    ch: "我们内心深处的痛苦",
                    ko: "우리 안에 있는 고통"
                },
                d: 164.2
            },
            {
                t: "Should never go away",
                translationMode: "en",
                tr: {
                    ja: "決して消えてはならない",
                    ch: "绝不应该消失",
                    ko: "결코 사라져서는 안 돼"
                },
                d: 167.7
            },
            {
                t: "zatsunen de Silence\n雑念(ざつねん)で Silence",
                tr: {
                    en: "Silence filled with distractions",
                    ch: "被杂念充斥的沉默",
                    ko: "잡념으로 가득 찬 침묵"
                },
                d: 171.5
            },
            {
                t: "tsuzurenai doukasen\n綴(つづ)れない導(どう)火(か)線(せん)",
                tr: {
                    en: "A fuse that cannot be pieced together",
                    ch: "无法连接起来的导火线",
                    ko: "이어 붙일 수 없는 도화선"
                },
                d: 175.3
            }
		]
	},
    lyric_provant: {
		    map: "ze_amdaporkeep",
		    message: "♪ MUSIC [ 澤野弘之 : PROVANT(feat. Jean-Ken Johnny & TAKUMA) ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "genwaku no taika\n幻惑(げんわく)の対(たい)価(か)",
                tr: {
                    en: "The price of illusion",
                    ch: "幻惑的代价",
                    ko: "환혹의 대가"
                },
                d: 8.0
            },
            {
                t: "Chya don't get it",
                translationMode: "en",
                tr: {
                    ja: "そんなの理解できない",
                    ch: "我才不懂那一套",
                    ko: "난 그런 거 이해 못 해"
                },
                d: 8.8
            },
            {
                t: "zetsumei ka gift ka no kyoui\n絶命(ぜつめい)かgiftかの脅(きょう)威(い)",
                tr: {
                    en: "The threat of death or a gift",
                    ch: "是死亡还是礼物的威胁",
                    ko: "죽음인가 선물인가 하는 위협"
                },
                d: 9.7
            },
            {
                t: "amanjite ukeru ka? That they tag you with\n甘(あま)んじて受(う)けるか? That they tag you with",
                tr: {
                    en: "Will you meekly accept the labels they give you?",
                    ch: "你要心甘情愿地接受他们给你贴上的标签吗？",
                    ko: "그들이 네게 붙인 낙인을 순순히 받아들일 건가?"
                },
                d: 11.4
            },
            {
                t: "So go face what's coming and don't ask why",
                translationMode: "en",
                tr: {
                    ja: "だから迫り来るものに立ち向かえ、理由など問うな",
                    ch: "所以，直面即将到来的一切，别问为什么",
                    ko: "그러니 다가올 일에 맞서고 이유는 묻지 마"
                },
                d: 13.5
            },
            {
                t: "dogaishi no fake ga kenkyo fukai\n度(ど)外(がい)視(し)のfakeが牽(けん)強(きょう)付(ふ)会(かい)",
                tr: {
                    en: "Ignoring everything, the fake is a forced argument",
                    ch: "将一切置之度外，虚假的东西不过是牵强附会",
                    ko: "모든 걸 도외시한 가짜는 억지스러운 궤변"
                },
                d: 15.8
            },
            {
                t: "I'm always getting your back",
                translationMode: "en",
                tr: {
                    ja: "いつだって君の味方だ",
                    ch: "我一直都会支持你",
                    ko: "난 언제나 네 편이야"
                },
                d: 17.8
            },
            {
                t: "But now you got to grip the trigger",
                translationMode: "en",
                tr: {
                    ja: "でも今は引き金を握らなきゃ",
                    ch: "但现在你必须扣住扳机",
                    ko: "하지만 이제 네가 방아쇠를 쥐어야 해"
                },
                d: 18.7
            },
            {
                t: "hirugaesu shinku\n翻(ひるがえ)す深(しん)紅(く)",
                tr: {
                    en: "A crimson that turns over",
                    ch: "翻转的深红",
                    ko: "뒤집히는 진홍"
                },
                d: 20.5
            },
            {
                t: "Come on Show me how you think",
                translationMode: "en",
                tr: {
                    ja: "さあ、君の考えを見せてみろ",
                    ch: "来吧，让我看看你的想法",
                    ko: "자, 네 생각을 보여 줘"
                },
                d: 21.3
            },
            {
                t: "tsunage samonakuba\n繋(つな)げ さもなくば",
                tr: {
                    en: "Connect, or else",
                    ch: "连接起来，否则",
                    ko: "이어라, 그렇지 않으면"
                },
                d: 22.9
            },
            {
                t: "tei kontorasuto no zenaku\n低(てい)コントラストの善悪(ぜんあく)",
                tr: {
                    en: "Good and evil in low contrast",
                    ch: "低对比度的善与恶",
                    ko: "낮은 대비의 선과 악"
                },
                d: 23.5
            },
            {
                t: "zange wo hakeba saikoro shidai\n懺(ざん)悔(げ)を吐(は)けば骰子(サイコロ)次(し)第(だい)",
                tr: {
                    en: "Once you confess, everything depends on the dice",
                    ch: "一旦吐露忏悔，结果便取决于骰子",
                    ko: "참회를 내뱉으면 모든 것은 주사위에 달렸어"
                },
                d: 25.3
            },
            {
                t: "Just like all the rest?",
                translationMode: "en",
                tr: {
                    ja: "他の連中と同じように？",
                    ch: "和其他人一样吗？",
                    ko: "다른 사람들과 똑같이?"
                },
                d: 27.6
            },
            {
                t: "Go take some cover",
                translationMode: "en",
                tr: {
                    ja: "身を隠せ",
                    ch: "快找掩护",
                    ko: "어서 몸을 숨겨"
                },
                d: 37.7
            },
            {
                t: "But you gotta break out to be the brat",
                translationMode: "en",
                tr: {
                    ja: "でも生意気な奴になるには殻を破らなきゃ",
                    ch: "但想成为那个叛逆的家伙，就必须挣脱束缚",
                    ko: "하지만 버릇없는 녀석이 되려면 틀을 깨야 해"
                },
                d: 39.3
            },
            {
                t: "cause you tired of being just a copycat",
                translationMode: "en",
                tr: {
                    ja: "ただの模倣者でいることにうんざりしているから",
                    ch: "因为你已经厌倦了只做一个模仿者",
                    ko: "그저 따라쟁이로 사는 게 지겨우니까"
                },
                d: 41.7
            },
            {
                t: "Feel the blues",
                translationMode: "en",
                tr: {
                    ja: "憂鬱を感じろ",
                    ch: "感受忧郁",
                    ko: "우울함을 느껴"
                },
                d: 43.9
            },
            {
                t: "chiratsuku sujigaki midasu kikatsu wo feedback\nチラつく筋(すじ)書(が)き乱(みだ)す飢(き)渇(かつ)をfeedback",
                tr: {
                    en: "Feedback on the thirst that disrupts the flickering script",
                    ch: "将扰乱闪烁剧本的饥渴化作反馈",
                    ko: "어른거리는 각본을 어지럽히는 갈증을 피드백으로"
                },
                d: 44.5
            },
            {
                t: "Duck and cover",
                translationMode: "en",
                tr: {
                    ja: "伏せて身を守れ",
                    ch: "卧倒并寻找掩护",
                    ko: "엎드려 몸을 숨겨"
                },
                d: 47.4
            },
            {
                t: "But you gotta bite back",
                translationMode: "en",
                tr: {
                    ja: "でも反撃しなきゃ",
                    ch: "但你必须反击",
                    ko: "하지만 맞서 싸워야 해"
                },
                d: 48.7
            },
            {
                t: "This ain't chitchat",
                translationMode: "en",
                tr: {
                    ja: "これは世間話なんかじゃない",
                    ch: "这可不是闲聊",
                    ko: "이건 잡담이 아니야"
                },
                d: 50.0
            },
            {
                t: "cause you tired of being just a copycat",
                translationMode: "en",
                tr: {
                    ja: "ただの模倣者でいることにうんざりしているから",
                    ch: "因为你已经厌倦了只做一个模仿者",
                    ko: "그저 따라쟁이로 사는 게 지겨우니까"
                },
                d: 51.0
            },
            {
                t: "Cuts and bruises",
                translationMode: "en",
                tr: {
                    ja: "切り傷と打撲",
                    ch: "伤口与淤青",
                    ko: "베인 상처와 멍"
                },
                d: 53.3
            },
            {
                t: "chouzoku shita jigen no keiyaku wo kizamu\n超(ちょう)俗(ぞく)した次(じ)元(げん)の契約(けいやく)を刻(きざ)む",
                tr: {
                    en: "Carve a contract of a transcendent dimension",
                    ch: "刻下超越世俗维度的契约",
                    ko: "세속을 초월한 차원의 계약을 새긴다"
                },
                d: 53.8
            },
            {
                t: "Fist emblazoned",
                translationMode: "en",
                tr: {
                    ja: "紋章を刻まれた拳",
                    ch: "刻有徽记的拳头",
                    ko: "문장이 새겨진 주먹"
                },
                d: 56.6
            },
            {
                t: "Don't pretend to be someone you're not cuz you feel",
                translationMode: "en",
                tr: {
                    ja: "自分ではない誰かのふりをするな、感じているのなら",
                    ch: "既然你有所感受，就别假装成另一个人",
                    ko: "무언가 느끼고 있다면 다른 사람인 척하지 마"
                },
                d: 58.0
            },
            {
                t: "semekonda in check nagitaoshita knight\n攻(せ)め込(こ)んだ in check なぎ倒(たお)した knight",
                tr: {
                    en: "The knight who stormed in and knocked them all down",
                    ch: "突入其中、将敌人全部击倒的骑士",
                    ko: "쳐들어가 모조리 쓰러뜨린 기사"
                },
                d: 60.4
            },
            {
                t: "Today's not the day for you to die",
                translationMode: "en",
                tr: {
                    ja: "今日はお前が死ぬ日じゃない",
                    ch: "今天还不是你丧命的时候",
                    ko: "오늘은 네가 죽을 날이 아니야"
                },
                d: 62.7
            },
            {
                t: "The drifting phantoms kudasu saihai\nThe drifting phantoms 下(くだ)す采配(さいはい)",
                tr: {
                    en: "The drifting phantoms make their move",
                    ch: "漂浮的幻影下达指挥",
                    ko: "떠도는 환영들이 지휘를 내린다"
                },
                d: 65.0
            },
            {
                t: "Don't pretend to be trapped",
                translationMode: "en",
                tr: {
                    ja: "閉じ込められたふりをするな",
                    ch: "别假装自己被困住了",
                    ko: "갇힌 척하지 마"
                },
                d: 67.4
            },
            {
                t: "You can always appeal",
                translationMode: "en",
                tr: {
                    ja: "いつだって異議を申し立てられる",
                    ch: "你随时都可以提出申诉",
                    ko: "언제든 이의를 제기할 수 있어"
                },
                d: 68.4
            },
            {
                t: "mutekou ni saji wo nageru tech wa nai\n無(む)抵抗(ていこう)に匙(さじ)を投(な)げるtechはない",
                tr: {
                    en: "There's no technique for giving up without resistance",
                    ch: "没有毫无抵抗就放弃的技巧",
                    ko: "저항도 없이 포기하는 기술 따윈 없어"
                },
                d: 69.6
            },
            {
                t: "So cast all your spells up in the sky",
                translationMode: "en",
                tr: {
                    ja: "さあ、空に向かってすべての呪文を放て",
                    ch: "所以，将所有咒语都施向天空",
                    ko: "그러니 모든 주문을 하늘에 쏟아부어"
                },
                d: 71.9
            },
            {
                t: "Judge his master hametsu tou genzai\nJudge his master 破(は)滅(めつ)問(と)う原罪(げんざい)",
                tr: {
                    en: "Judge his master, the original sin that questions destruction",
                    ch: "审判他的主人，那质问毁灭的原罪",
                    ko: "그의 주인을 심판하라, 파멸을 묻는 원죄"
                },
                d: 74.3
            },
            {
                t: "Impersonator",
                translationMode: "en",
                tr: {
                    ja: "偽物",
                    ch: "冒名顶替者",
                    ko: "사칭자"
                },
                d: 77.8
            },
            {
                t: "Chya don't get it",
                translationMode: "en",
                tr: {
                    ja: "そんなの理解できない",
                    ch: "我才不懂那一套",
                    ko: "난 그런 거 이해 못 해"
                },
                d: 78.8
            },
            {
                t: "Get dressed and feast upon it",
                translationMode: "en",
                tr: {
                    ja: "身支度を整えて、それを貪れ",
                    ch: "做好准备，尽情享用吧",
                    ko: "차려입고 그것을 마음껏 즐겨"
                },
                d: 79.8
            },
            {
                t: "You're not sick of the labels that they tag you with?",
                translationMode: "en",
                tr: {
                    ja: "他人に貼られるレッテルにうんざりしていないのか？",
                    ch: "你难道不厌倦别人给你贴上的标签吗？",
                    ko: "남들이 네게 붙이는 꼬리표가 지겹지도 않아?"
                },
                d: 81.3
            },
            {
                t: "So go face what's coming and don't ask why",
                translationMode: "en",
                tr: {
                    ja: "だから迫り来るものに立ち向かえ、理由など問うな",
                    ch: "所以，直面即将到来的一切，别问为什么",
                    ko: "그러니 다가올 일에 맞서고 이유는 묻지 마"
                },
                d: 83.5
            },
            {
                t: "You can't sit and fake a headache and cry",
                translationMode: "en",
                tr: {
                    ja: "頭痛のふりをして座り込み、泣いているわけにはいかない",
                    ch: "你不能坐在那里，装作头痛然后哭泣",
                    ko: "앉아서 두통이 있는 척하며 울고 있을 순 없어"
                },
                d: 85.9
            },
            {
                t: "I'm always getting your back",
                translationMode: "en",
                tr: {
                    ja: "いつだって君の味方だ",
                    ch: "我一直都会支持你",
                    ko: "난 언제나 네 편이야"
                },
                d: 87.9
            },
            {
                t: "But now you got to grip the trigger",
                translationMode: "en",
                tr: {
                    ja: "でも今は引き金を握らなきゃ",
                    ch: "但现在你必须扣住扳机",
                    ko: "하지만 이제 네가 방아쇠를 쥐어야 해"
                },
                d: 88.7
            },
            {
                t: "Surf or sink",
                translationMode: "en",
                tr: {
                    ja: "乗りこなすか、沈むか",
                    ch: "乘风破浪，或是沉沦",
                    ko: "파도를 타거나 가라앉거나"
                },
                d: 90.7
            },
            {
                t: "Come on Show me how you think",
                translationMode: "en",
                tr: {
                    ja: "さあ、君の考えを見せてみろ",
                    ch: "来吧，让我看看你的想法",
                    ko: "자, 네 생각을 보여 줘"
                },
                d: 91.4
            },
            {
                t: "Now get some and be yourself and no backin' out",
                translationMode: "en",
                tr: {
                    ja: "さあ、手に入れて自分らしくあれ、もう後戻りするな",
                    ch: "现在去争取属于你的东西，做自己，绝不退缩",
                    ko: "이제 쟁취하고 너답게 행동해, 물러서지 마"
                },
                d: 92.9
            },
            {
                t: "Now get some, yeah",
                translationMode: "en",
                tr: {
                    ja: "さあ、手に入れろ",
                    ch: "现在就去争取吧",
                    ko: "자, 이제 쟁취해"
                },
                d: 95.2
            },
            {
                t: "And cast the first die",
                translationMode: "en",
                tr: {
                    ja: "そして最初のサイコロを振れ",
                    ch: "然后掷出第一颗骰子",
                    ko: "그리고 첫 번째 주사위를 던져"
                },
                d: 96.1
            },
            {
                t: "gyakusetsu yugamu reimei\n逆(ぎゃく)説(せつ)歪(ゆが)む黎明(れいめい)",
                tr: {
                    en: "A paradox distorts the dawn",
                    ch: "悖论扭曲了黎明",
                    ko: "역설이 여명을 뒤틀어"
                },
                d: 97.4
            },
            {
                t: "Go take some cover",
                translationMode: "en",
                tr: {
                    ja: "身を隠せ",
                    ch: "快找掩护",
                    ko: "어서 몸을 숨겨"
                },
                d: 107.6
            },
            {
                t: "But you gotta break out to be the brat",
                translationMode: "en",
                tr: {
                    ja: "でも生意気な奴になるには殻を破らなきゃ",
                    ch: "但想成为那个叛逆的家伙，就必须挣脱束缚",
                    ko: "하지만 버릇없는 녀석이 되려면 틀을 깨야 해"
                },
                d: 109.2
            },
            {
                t: "cause you tired of being just a copycat",
                translationMode: "en",
                tr: {
                    ja: "ただの模倣者でいることにうんざりしているから",
                    ch: "因为你已经厌倦了只做一个模仿者",
                    ko: "그저 따라쟁이로 사는 게 지겨우니까"
                },
                d: 111.4
            },
            {
                t: "Feel the blues",
                translationMode: "en",
                tr: {
                    ja: "憂鬱を感じろ",
                    ch: "感受忧郁",
                    ko: "우울함을 느껴"
                },
                d: 113.8
            },
            {
                t: "giratsuku yubisaki chirashu mikan no feedback\nギラつく指先(ゆびさき)散(ち)らす未(み)完(かん)のfeedback",
                tr: {
                    en: "Feedback from unfinished things scattered by gleaming fingertips",
                    ch: "闪耀的指尖散落着未完成的反馈",
                    ko: "번뜩이는 손끝이 흩뿌리는 미완성의 피드백"
                },
                d: 114.4
            },
            {
                t: "Duck and cover",
                translationMode: "en",
                tr: {
                    ja: "伏せて身を守れ",
                    ch: "卧倒并寻找掩护",
                    ko: "엎드려 몸을 숨겨"
                },
                d: 117.1
            },
            {
                t: "But you gotta bite back",
                translationMode: "en",
                tr: {
                    ja: "でも反撃しなきゃ",
                    ch: "但你必须反击",
                    ko: "하지만 맞서 싸워야 해"
                },
                d: 118.4
            },
            {
                t: "This ain't chitchat",
                translationMode: "en",
                tr: {
                    ja: "これは世間話なんかじゃない",
                    ch: "这可不是闲聊",
                    ko: "이건 잡담이 아니야"
                },
                d: 120.0
            },
            {
                t: "cause you tired of being just a copycat",
                translationMode: "en",
                tr: {
                    ja: "ただの模倣者でいることにうんざりしているから",
                    ch: "因为你已经厌倦了只做一个模仿者",
                    ko: "그저 따라쟁이로 사는 게 지겨우니까"
                },
                d: 120.8
            },
            {
                t: "Cuts and bruises",
                translationMode: "en",
                tr: {
                    ja: "切り傷と打撲",
                    ch: "伤口与淤青",
                    ko: "베인 상처와 멍"
                },
                d: 123.1
            },
            {
                t: "moumokuteki etsu no shingan\n盲目的(もうもくてき)悦(えつ)の真贋(しんがん)",
                tr: {
                    en: "The authenticity of blind pleasure",
                    ch: "盲目欢愉的真假",
                    ko: "맹목적인 쾌락의 진위"
                },
                d: 123.8
            },
            {
                t: "Go take some cover",
                translationMode: "en",
                tr: {
                    ja: "身を隠せ",
                    ch: "快找掩护",
                    ko: "어서 몸을 숨겨"
                },
                d: 126.2
            },
            {
                t: "But you gotta break out to be the brat",
                translationMode: "en",
                tr: {
                    ja: "でも生意気な奴になるには殻を破らなきゃ",
                    ch: "但想成为那个叛逆的家伙，就必须挣脱束缚",
                    ko: "하지만 버릇없는 녀석이 되려면 틀을 깨야 해"
                },
                d: 127.7
            },
            {
                t: "cause you tired of being just a copycat",
                translationMode: "en",
                tr: {
                    ja: "ただの模倣者でいることにうんざりしているから",
                    ch: "因为你已经厌倦了只做一个模仿者",
                    ko: "그저 따라쟁이로 사는 게 지겨우니까"
                },
                d: 130.1
            },
            {
                t: "Feel the blues",
                translationMode: "en",
                tr: {
                    ja: "憂鬱を感じろ",
                    ch: "感受忧郁",
                    ko: "우울함을 느껴"
                },
                d: 132.5
            },
            {
                t: "chiratsuku sujigaki midasu kikatsu wo feedback\nチラつく筋(すじ)書(が)き乱(みだ)す飢(き)渇(かつ)をfeedback",
                tr: {
                    en: "Feedback on the thirst that disrupts the flickering script",
                    ch: "将扰乱闪烁剧本的饥渴化作反馈",
                    ko: "어른거리는 각본을 어지럽히는 갈증을 피드백으로"
                },
                d: 133.1
            },
            {
                t: "Duck and cover",
                translationMode: "en",
                tr: {
                    ja: "伏せて身を守れ",
                    ch: "卧倒并寻找掩护",
                    ko: "엎드려 몸을 숨겨"
                },
                d: 136.0
            },
            {
                t: "But you gotta bite back",
                translationMode: "en",
                tr: {
                    ja: "でも反撃しなきゃ",
                    ch: "但你必须反击",
                    ko: "하지만 맞서 싸워야 해"
                },
                d: 137.3
            },
            {
                t: "This ain't chitchat",
                translationMode: "en",
                tr: {
                    ja: "これは世間話なんかじゃない",
                    ch: "这可不是闲聊",
                    ko: "이건 잡담이 아니야"
                },
                d: 138.6
            },
            {
                t: "cause you tired of being just a copycat",
                translationMode: "en",
                tr: {
                    ja: "ただの模倣者でいることにうんざりしているから",
                    ch: "因为你已经厌倦了只做一个模仿者",
                    ko: "그저 따라쟁이로 사는 게 지겨우니까"
                },
                d: 139.5
            },
            {
                t: "Cuts and bruises",
                translationMode: "en",
                tr: {
                    ja: "切り傷と打撲",
                    ch: "伤口与淤青",
                    ko: "베인 상처와 멍"
                },
                d: 141.8
            },
            {
                t: "chouzoku shita jigen no keiyaku wo kizamu\n超(ちょう)俗(ぞく)した次(じ)元(げん)の契約(けいやく)を刻(きざ)む",
                tr: {
                    en: "Carve a contract of a transcendent dimension",
                    ch: "刻下超越世俗维度的契约",
                    ko: "세속을 초월한 차원의 계약을 새긴다"
                },
                d: 142.4
            },
            {
                t: "Fist emblazoned",
                translationMode: "en",
                tr: {
                    ja: "紋章を刻まれた拳",
                    ch: "刻有徽记的拳头",
                    ko: "문장이 새겨진 주먹"
                },
                d: 145.2
            },
            {
                t: "Don't pretend to be someone you're not cuz you feel",
                translationMode: "en",
                tr: {
                    ja: "自分ではない誰かのふりをするな、感じているのなら",
                    ch: "既然你有所感受，就别假装成另一个人",
                    ko: "무언가 느끼고 있다면 다른 사람인 척하지 마"
                },
                d: 146.7
            },
            {
                t: "semekonda in check nagitaoshita knight\n攻(せ)め込(こ)んだ in check なぎ倒(たお)した knight",
                tr: {
                    en: "The knight who stormed in and knocked them all down",
                    ch: "突入其中、将敌人全部击倒的骑士",
                    ko: "쳐들어가 모조리 쓰러뜨린 기사"
                },
                d: 148.9
            },
            {
                t: "Today's not the day for you to die",
                translationMode: "en",
                tr: {
                    ja: "今日はお前が死ぬ日じゃない",
                    ch: "今天还不是你丧命的时候",
                    ko: "오늘은 네가 죽을 날이 아니야"
                },
                d: 151.0
            },
            {
                t: "The drifting phantoms kudasu saihai\nThe drifting phantoms 下(くだ)す采配(さいはい)",
                tr: {
                    en: "The drifting phantoms make their move",
                    ch: "漂浮的幻影下达指挥",
                    ko: "떠도는 환영들이 지휘를 내린다"
                },
                d: 153.2
            },
            {
                t: "Don't pretend to be trapped",
                translationMode: "en",
                tr: {
                    ja: "閉じ込められたふりをするな",
                    ch: "别假装自己被困住了",
                    ko: "갇힌 척하지 마"
                },
                d: 155.6
            },
            {
                t: "You can always appeal",
                translationMode: "en",
                tr: {
                    ja: "いつだって異議を申し立てられる",
                    ch: "你随时都可以提出申诉",
                    ko: "언제든 이의를 제기할 수 있어"
                },
                d: 157.0
            },
            {
                t: "mutekou ni saji wo nageru tech wa nai\n無(む)抵抗(ていこう)に匙(さじ)を投(な)げる tech はない",
                tr: {
                    en: "There's no technique for giving up without resistance",
                    ch: "没有毫无抵抗就放弃的技巧",
                    ko: "저항도 없이 포기하는 기술 따윈 없어"
                },
                d: 158.1
            },
            {
                t: "So cast all your spells up in the sky",
                translationMode: "en",
                tr: {
                    ja: "さあ、空に向かってすべての呪文を放て",
                    ch: "所以，将所有咒语都施向天空",
                    ko: "그러니 모든 주문을 하늘에 쏟아부어"
                },
                d: 160.4
            },
            {
                t: "Judge his master hametsu tou genzai\nJudge his master 破(は)滅(めつ)問(と)う原罪(げんざい)",
                tr: {
                    en: "Judge his master, the original sin that questions destruction",
                    ch: "审判他的主人，那质问毁灭的原罪",
                    ko: "그의 주인을 심판하라, 파멸을 묻는 원죄"
                },
                d: 162.9
            }
		]
	},
    lyric_soragoto: {
		    map: "ze_amdaporkeep",
		    message: "♪ MUSIC [ 明透 : ソラゴト ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "sou ieba sou kono mune no ana\nそう言(い)えばそうこの胸(むね)の穴(あな)",
                tr: {
                    en: "Come to think of it, there's a hole in my heart",
                    ch: "这么说来，我的心中确实有个空洞",
                    ko: "그러고 보니 그래, 이 가슴에는 구멍이 있어"
                },
                d: 5.8
            },
            {
                t: "ki ni mo tomenaideita yo\n気(き)にも留(と)めないでいたよ",
                tr: {
                    en: "I didn't even pay attention to it",
                    ch: "我甚至从未放在心上",
                    ko: "신경조차 쓰지 않고 있었어"
                },
                d: 9.4
            },
            {
                t: "donna guai ni mieteru no?\nどんな具(ぐ)合(あい)に見(み)えてるの？",
                tr: {
                    en: "How does it look to you?",
                    ch: "在你看来，它是什么样子的？",
                    ko: "너에겐 어떻게 보이는 거야?"
                },
                d: 13.0
            },
            {
                t: "ima sara dakedo ne\n今更(いまさら)だけどね",
                tr: {
                    en: "Though it's a little late to say this",
                    ch: "虽然现在才说已经有些迟了",
                    ko: "이제 와서 하는 말이지만"
                },
                d: 16.3
            },
            {
                t: "yakusoku janai souteinai de tsurai\n約束(やくそく)じゃない想定内(そうていない)で辛(つら)い",
                tr: {
                    en: "It hurts because it was never promised, yet it was expected",
                    ch: "明明没有约定，却早在预料之中，这令人难受",
                    ko: "약속한 것도 아닌데 예상했던 일이라 괴로워"
                },
                d: 20.0
            },
            {
                t: "tsuzuki wa mata mochikoshi darou\n続(つづ)きはまた持(も)ち越(こ)しだろう",
                tr: {
                    en: "The rest will have to wait until another time",
                    ch: "剩下的部分大概又要留到下次了吧",
                    ko: "뒷이야기는 또 다음으로 미루겠지"
                },
                d: 23.6
            },
            {
                t: "tte naze ushinau kara raku ni naru\nって何故(なぜ)失(うしな)うから楽(らく)になる",
                tr: {
                    en: "Why is it that losing something makes things easier?",
                    ch: "为什么失去之后反而会变得轻松呢？",
                    ko: "대체 왜 잃어버리면 편해지는 걸까?"
                },
                d: 26.2
            },
            {
                t: "sore demo sukoshi\nそれでも少(すこ)し",
                tr: {
                    en: "Even so, just a little",
                    ch: "即便如此，还是稍微",
                    ko: "그래도 조금은"
                },
                d: 32.7
            },
            {
                t: "muki ni nattatte\nムキになったって",
                tr: {
                    en: "Even if I get worked up",
                    ch: "即使变得气急败坏",
                    ko: "괜히 발끈해 봐도"
                },
                d: 34.8
            },
            {
                t: "kamawain da\n構(かま)わないんだ",
                tr: {
                    en: "I don't mind",
                    ch: "我不在乎",
                    ko: "상관없어"
                },
                d: 38.2
            },
            {
                t: "zutto shibireteru kara\nずっと痺(しび)れてるから",
                tr: {
                    en: "Because I've been numb all this time",
                    ch: "因为我一直都处于麻木之中",
                    ko: "계속 감각이 무뎌져 있으니까"
                },
                d: 41.2
            },
            {
                t: "awai hikari ni azamukareru\n淡(あわ)い光(ひかり)に欺(あざむ)かれる",
                tr: {
                    en: "Deceived by a faint light",
                    ch: "被微弱的光芒所欺骗",
                    ko: "희미한 빛에 속아 넘어가"
                },
                d: 44.5
            },
            {
                t: "kaze ni idakare suna ni toke\n風(かぜ)に抱(だ)かれ砂(すな)に溶(と)け",
                tr: {
                    en: "Embraced by the wind, dissolving into the sand",
                    ch: "被风拥抱，融化于沙中",
                    ko: "바람에 안겨 모래 속으로 녹아들어"
                },
                d: 48.0
            },
            {
                t: "mitasareru made koko ni iyou\n満(み)たされるまでここに居(い)よう",
                tr: {
                    en: "Let's stay here until we're fulfilled",
                    ch: "让我们待在这里，直到得到满足",
                    ko: "충족될 때까지 여기에 있자"
                },
                d: 51.4
            },
            {
                t: "kitto onaji ishiki wo shiru\nきっと同(おな)じ意(い)識(しき)を知(し)る",
                tr: {
                    en: "Surely, we'll come to know the same consciousness",
                    ch: "我们一定会理解同样的意识",
                    ko: "분명 같은 의식을 알게 될 거야"
                },
                d: 54.8
            },
            {
                t: "ubatte misete ai no uta wo\n奪(うば)ってみせて愛(あい)の歌(うた)を",
                tr: {
                    en: "Show me that you can steal the song of love",
                    ch: "让我看看你能否夺走这首爱的歌",
                    ko: "사랑의 노래를 빼앗아 봐"
                },
                d: 58.2
            },
            {
                t: "itami ni nita tarinai mono\n痛(いた)みに似(に)た足(た)りないもの",
                tr: {
                    en: "Something missing that feels like pain",
                    ch: "一种仿佛疼痛般的匮乏",
                    ko: "아픔과도 닮은 결핍"
                },
                d: 61.7
            },
            {
                t: "nami no you ni uchiyoseru\n波(なみ)のように打(う)ち寄(よ)せる",
                tr: {
                    en: "It comes surging in like waves",
                    ch: "如同海浪般不断涌来",
                    ko: "파도처럼 밀려와"
                },
                d: 65.1
            },
            {
                t: "soko ni todomaru misarashi no omoi\n底(そこ)に留(とど)まる未(み)晒(さら)しの想(おも)い",
                tr: {
                    en: "Unfinished feelings lingering at the bottom",
                    ch: "停留在深处、尚未坦露的情感",
                    ko: "밑바닥에 머무는 아직 드러내지 못한 마음"
                },
                d: 70.9
            },
            {
                t: "jama ni naranai no mo yarusenai\n邪(じゃ)魔(ま)にならないのもやるせない",
                tr: {
                    en: "Even being no trouble to anyone feels unbearable",
                    ch: "连自己不会造成麻烦这件事，也令人无可奈何",
                    ko: "누구에게도 방해가 되지 않는다는 것조차 괴로워"
                },
                d: 74.4
            },
            {
                t: "samete shimau mae ni owaraseyou\n醒(さ)めてしまう前(まえ)に終(お)わらせよう",
                tr: {
                    en: "Let's end it before the feeling fades",
                    ch: "趁一切还未冷却，就让它结束吧",
                    ko: "마음이 식어 버리기 전에 끝내자"
                },
                d: 78.0
            },
            {
                t: "osamari ga ii no wa tanomoshii\n収(おさ)まりが良(よ)いのは頼(たの)もしい",
                tr: {
                    en: "It's reassuring when everything falls neatly into place",
                    ch: "事情能够妥善解决，确实令人安心",
                    ko: "모든 것이 잘 정리되는 건 든든해"
                },
                d: 81.3
            },
            {
                t: "sono ato\nそのあと",
                tr: {
                    en: "After that",
                    ch: "在那之后",
                    ko: "그 후에"
                },
                d: 84.7
            },
            {
                t: "itoshiku nattatte\n愛(いと)おしくなったって",
                tr: {
                    en: "Even if it becomes dear to me",
                    ch: "即使变得令人怜爱",
                    ko: "소중하게 느껴진다 해도"
                },
                d: 86.0
            },
            {
                t: "kamawain da\n構(かま)わないんだ",
                tr: {
                    en: "I don't mind",
                    ch: "我不在乎",
                    ko: "상관없어"
                },
                d: 89.6
            },
            {
                t: "zutto shibireteru kara\nずっと痺(しび)れてるから",
                tr: {
                    en: "Because I've been numb all this time",
                    ch: "因为我一直都处于麻木之中",
                    ko: "계속 감각이 무뎌져 있으니까"
                },
                d: 92.5
            },
            {
                t: "awai hikari ni azamukareru\n淡(あわ)い光(ひかり)に欺(あざむ)かれる",
                tr: {
                    en: "Deceived by a faint light",
                    ch: "被微弱的光芒所欺骗",
                    ko: "희미한 빛에 속아 넘어가"
                },
                d: 95.9
            },
            {
                t: "toki ga senaka wo oikoshitara\n時(とき)が背(せ)中(なか)を追(お)い越(こ)したら",
                tr: {
                    en: "When time overtakes me",
                    ch: "当时间从我身后超越而过",
                    ko: "시간이 내 등을 앞질러 간다면"
                },
                d: 99.4
            },
            {
                t: "yume wa koko ni oiteku yo\n夢(ゆめ)はここにおいてくよ",
                tr: {
                    en: "I'll leave my dreams here",
                    ch: "我会把梦想留在这里",
                    ko: "꿈은 여기에 두고 갈게"
                },
                d: 102.8
            },
            {
                t: "kitto onaji ishiki wo shiru\nきっと同(おな)じ意(い)識(しき)を知(し)る",
                tr: {
                    en: "Surely, we'll come to know the same consciousness",
                    ch: "我们一定会理解同样的意识",
                    ko: "분명 같은 의식을 알게 될 거야"
                },
                d: 106.3
            },
            {
                t: "ubatte misete ai no uta wo\n奪(うば)ってみせて哀(あい)の歌(うた)を",
                tr: {
                    en: "Show me that you can steal the song of sorrow",
                    ch: "让我看看你能否夺走这首悲伤之歌",
                    ko: "슬픔의 노래를 빼앗아 봐"
                },
                d: 109.5
            },
            {
                t: "sukui ni nita moroi mono\n救(すく)いに似(に)た脆(もろ)いもの",
                tr: {
                    en: "Something fragile that resembles salvation",
                    ch: "那脆弱得仿佛救赎的东西",
                    ko: "구원과도 닮은 연약한 것"
                },
                d: 113.1
            },
            {
                t: "fureru tabi ni itamete shimau\n触(ふ)れる度(たび)に痛(いた)めてしまう",
                tr: {
                    en: "It hurts every time I touch it",
                    ch: "每次触碰都会带来伤痛",
                    ko: "닿을 때마다 아프게 하고 말아"
                },
                d: 116.6
            },
            {
                t: "kioku to tsunagatteru tobira wo tataite miru\n記(き)憶(おく)と繋(つな)がってる扉(とびら)を叩(たた)いてみる",
                tr: {
                    en: "I'll try knocking on the door connected to my memories",
                    ch: "我试着敲响那扇与记忆相连的门",
                    ko: "기억과 이어진 문을 두드려 볼게"
                },
                d: 120.8
            },
            {
                t: "ato dore kurai shinjirareru\nあとどれくらい信(しん)じられる",
                tr: {
                    en: "How much longer can I keep believing?",
                    ch: "我还能继续相信多久？",
                    ko: "앞으로 얼마나 더 믿을 수 있을까?"
                },
                d: 128.1
            },
            {
                t: "sono saki wo susumu riyuu demo arun da\nその先(さき)を進(すす)む理由(りゆう)でもあるんだ",
                tr: {
                    en: "It's also a reason to keep moving forward",
                    ch: "这也是继续向前迈进的理由",
                    ko: "그 앞을 향해 나아갈 이유이기도 해"
                },
                d: 134.4
            },
            {
                t: "zutto tsuzuiteku nara\nずっと続(つづ)いてくなら",
                tr: {
                    en: "If it is going to continue forever",
                    ch: "如果这一切会一直持续下去",
                    ko: "계속 이어진다면"
                },
                d: 140.7
            },
            {
                t: "isso kono mama de ii\nいっそこのままでいい",
                tr: {
                    en: "Perhaps it's better to leave things as they are",
                    ch: "干脆就这样保持现状也好",
                    ko: "차라리 이대로도 괜찮아"
                },
                d: 147.4
            },
            {
                t: "zutto shibireteru kara\nずっと痺(しび)れてるから",
                tr: {
                    en: "Because I've been numb all this time",
                    ch: "因为我一直都处于麻木之中",
                    ko: "계속 감각이 무뎌져 있으니까"
                },
                d: 154.1
            },
            {
                t: "awai hikari ni azamukareru\n淡(あわ)い光(ひかり)に欺(あざむ)かれる",
                tr: {
                    en: "Deceived by a faint light",
                    ch: "被微弱的光芒所欺骗",
                    ko: "희미한 빛에 속아 넘어가"
                },
                d: 157.5
            },
            {
                t: "kaze ni idakare suna ni toke\n風(かぜ)に抱(だ)かれ砂(すな)に溶(と)け",
                tr: {
                    en: "Embraced by the wind, dissolving into the sand",
                    ch: "被风拥抱，融化于沙中",
                    ko: "바람에 안겨 모래 속으로 녹아들어"
                },
                d: 161.0
            },
            {
                t: "mitasareru made koko ni iyou\n満(み)たされるまでここに居(い)よう",
                tr: {
                    en: "Let's stay here until we're fulfilled",
                    ch: "让我们待在这里，直到得到满足",
                    ko: "충족될 때까지 여기에 있자"
                },
                d: 164.5
            },
            {
                t: "kitto onaji ishiki wo shiru\nきっと同(おな)じ意(い)識(しき)を知(し)る",
                tr: {
                    en: "Surely, we'll come to know the same consciousness",
                    ch: "我们一定会理解同样的意识",
                    ko: "분명 같은 의식을 알게 될 거야"
                },
                d: 167.9
            },
            {
                t: "ubatte misete ai no uta wo\n奪(うば)ってみせて愛(あい)の歌(うた)を",
                tr: {
                    en: "Show me that you can steal the song of love",
                    ch: "让我看看你能否夺走这首爱的歌",
                    ko: "사랑의 노래를 빼앗아 봐"
                },
                d: 171.5
            },
            {
                t: "itami ni nita tarinai mono\n痛(いた)みに似(に)た足(た)りないもの",
                tr: {
                    en: "Something missing that feels like pain",
                    ch: "一种仿佛疼痛般的匮乏",
                    ko: "아픔과도 닮은 결핍"
                },
                d: 174.7
            },
            {
                t: "nami no you ni uchiyoseru\n波(なみ)のように打(う)ち寄(よ)せる",
                tr: {
                    en: "It comes surging in like waves",
                    ch: "如同海浪般不断涌来",
                    ko: "파도처럼 밀려와"
                },
                d: 178.2
            },
            {
                t: "sou ieba sou kono mune no ana\nそう言(い)えばそうこの胸(むね)の穴(あな)",
                tr: {
                    en: "Come to think of it, there's a hole in my heart",
                    ch: "这么说来，我的心中确实有个空洞",
                    ko: "그러고 보니 그래, 이 가슴에는 구멍이 있어"
                },
                d: 184.3
            },
            {
                t: "ki ni mo tomenaideita yo\n気(き)にも留(と)めないでいたよ",
                tr: {
                    en: "I didn't even pay attention to it",
                    ch: "我甚至从未放在心上",
                    ko: "신경조차 쓰지 않고 있었어"
                },
                d: 187.6
            },
            {
                t: "atarashii michi ni narun da\n新(あたら)しい道(みち)になるんだ",
                tr: {
                    en: "It will become a new path",
                    ch: "它将成为一条新的道路",
                    ko: "새로운 길이 되는 거야"
                },
                d: 191.0
            },
            {
                t: "ima wa umaku ienai kedo\n今(いま)はうまく言(い)えないけど",
                tr: {
                    en: "I can't put it into words very well right now, but",
                    ch: "虽然现在还无法好好表达，但是",
                    ko: "지금은 제대로 말할 수 없지만"
                },
                d: 194.6
            }
		]
	},
    lyric_black_tar: {
		message: "♪ MUSIC [ 澤野弘之 : Black tar(feat. mpi & David Whitaker) ]",
		style: LYRIC_DEFAULTS_EN,
		lines: [
			{
                t: "Not even a distant land",
                tr: {
                    ja: "遠く離れた土地でさえない",
                    ch: "甚至连遥远的异乡都不是",
                    ko: "머나먼 땅조차 아니야"
                },
                d: 50.0
            },
            {
                t: "We're stuck on a whole different planet",
                tr: {
                    ja: "僕らはまったく別の惑星に取り残されている",
                    ch: "我们被困在一个截然不同的星球上",
                    ko: "우린 완전히 다른 행성에 갇혀 있어"
                },
                d: 51.5
            },
            {
                t: "No peace lookin' at the sky, trouble's always all around",
                tr: {
                    ja: "空を見上げても安らぎはない、周りはいつもトラブルだらけ",
                    ch: "仰望天空也得不到安宁，麻烦总是无处不在",
                    ko: "하늘을 올려다봐도 평화는 없어, 사방이 온통 문제투성이야"
                },
                d: 53.7
            },
            {
                t: "So we stay quick with the guns and cannons",
                tr: {
                    ja: "だから僕らは銃と大砲をすぐに扱えるようにしている",
                    ch: "所以我们时刻准备好使用枪械和大炮",
                    ko: "그래서 우린 총과 대포를 재빨리 다룰 준비를 해"
                },
                d: 55.9
            },
            {
                t: "Standing as long as we can",
                tr: {
                    ja: "できる限り立ち続ける",
                    ch: "尽可能坚持下去",
                    ko: "할 수 있는 한 버텨 서 있어"
                },
                d: 58.0
            },
            {
                t: "Until we get all dolls up",
                tr: {
                    ja: "人形たちがみんな立ち上がるまで",
                    ch: "直到所有人偶都站起来",
                    ko: "모든 인형이 일어설 때까지"
                },
                d: 59.0
            },
            {
                t: "Then call all bets off, we'll blow through your tar",
                tr: {
                    ja: "それなら賭けはすべてなしだ、お前のタールを突き破ってやる",
                    ch: "那就取消所有赌注，我们会冲破你的黑色黏液",
                    ko: "그럼 모든 내기를 끝내고, 네 타르를 뚫고 나가겠어"
                },
                d: 61.1
            },
            {
                t: "Dealing with lives messed up",
                tr: {
                    ja: "めちゃくちゃになった命と向き合う",
                    ch: "面对那些支离破碎的生命",
                    ko: "엉망이 되어버린 삶을 마주하며"
                },
                d: 62.9
            },
            {
                t: "On a sea of dark matter, every minute matters",
                tr: {
                    ja: "暗黒物質の海では、一分一秒が大切だ",
                    ch: "在暗物质之海中，每一分钟都至关重要",
                    ko: "암흑 물질의 바다에서는 매 순간이 중요해"
                },
                d: 79.4
            },
            {
                t: "Living while other lives shatter",
                tr: {
                    ja: "他の命が砕け散る中で生きている",
                    ch: "在他人的生命支离破碎之际苟活",
                    ko: "다른 이들의 삶이 산산조각 나는 와중에도 살아가"
                },
                d: 81.5
            },
            {
                t: "Seeing ghosts scatter, as they pour out",
                tr: {
                    ja: "亡霊たちが溢れ出し、散り散りになるのを目にする",
                    ch: "看着幽灵涌出并四散开来",
                    ko: "유령들이 쏟아져 나와 흩어지는 모습을 보며"
                },
                d: 82.9
            },
            {
                t: "We can handle them",
                tr: {
                    ja: "奴らなら対処できる",
                    ch: "我们能对付它们",
                    ko: "우린 저것들을 상대할 수 있어"
                },
                d: 85.0
            },
            {
                t: "It's the tar taking over that came unexpected",
                tr: {
                    ja: "予想外だったのは、タールに侵食され始めたことだ",
                    ch: "出乎意料的是，黑色黏液开始侵蚀一切",
                    ko: "예상치 못했던 건 타르가 잠식하기 시작했다는 거야"
                },
                d: 86.2
            },
            {
                t: "Hard to accept it, getting marked for death",
                tr: {
                    ja: "死の宣告を受けたことを受け入れるのは難しい",
                    ch: "很难接受自己已被判了死刑",
                    ko: "죽음을 선고받았다는 사실을 받아들이기 힘들어"
                },
                d: 88.1
            },
            {
                t: "Seeing friends snatched and darkly possessed",
                tr: {
                    ja: "仲間たちがさらわれ、闇に取り憑かれるのを目にする",
                    ch: "眼看着朋友被掳走，被黑暗附身",
                    ko: "친구들이 납치되어 어둠에 사로잡히는 모습을 보며"
                },
                d: 90.5
            },
            {
                t: "The tar inside stealing the body and breath",
                tr: {
                    ja: "体の中のタールが肉体と呼吸を奪っていく",
                    ch: "体内的黑色黏液正在夺走身体与呼吸",
                    ko: "몸속의 타르가 육체와 숨결을 빼앗아 가"
                },
                d: 92.2
            },
            {
                t: "Till only a shell is left",
                tr: {
                    ja: "抜け殻だけが残るまで",
                    ch: "直到最后只剩下一具空壳",
                    ko: "껍데기만 남을 때까지"
                },
                d: 94.5
            },
            {
                t: "Witness to Hell in the flesh",
                tr: {
                    ja: "この身で地獄を目の当たりにする",
                    ch: "亲眼见证人间炼狱",
                    ko: "살아 있는 몸으로 지옥을 목격해"
                },
                d: 95.8
            },
            {
                t: "A fight to the death",
                tr: {
                    ja: "死ぬまで続く戦い",
                    ch: "一场不死不休的战斗",
                    ko: "죽을 때까지 이어지는 싸움"
                },
                d: 97.2
            },
            {
                t: "Screaming 'Where's the relief?'",
                tr: {
                    ja: "「救いはどこにある？」と叫びながら",
                    ch: "尖叫着：「解脱在哪里？」",
                    ko: "「구원은 어디에 있어?」라고 외치며"
                },
                d: 98.3
            },
            {
                t: "Maybe no more sleep",
                tr: {
                    ja: "もう眠れないのかもしれない",
                    ch: "或许再也无法入眠",
                    ko: "어쩌면 더는 잠들 수 없을지도 몰라"
                },
                d: 99.7
            },
            {
                t: "All are swallowed in grief",
                tr: {
                    ja: "誰もが悲しみに飲み込まれていく",
                    ch: "所有人都被悲伤吞噬",
                    ko: "모두가 슬픔에 삼켜져 가"
                },
                d: 100.9
            },
            {
                t: "Images start to stalk like a beast",
                tr: {
                    ja: "映像が獣のように追いかけてくる",
                    ch: "那些画面开始像野兽一样纠缠着我",
                    ko: "그 장면들이 짐승처럼 나를 쫓기 시작해"
                },
                d: 102.2
            },
            {
                t: "I hear voices, but no one talking to me",
                tr: {
                    ja: "声が聞こえるのに、誰も僕に話しかけてはいない",
                    ch: "我听见了声音，却没有人在和我说话",
                    ko: "목소리는 들리지만, 아무도 내게 말을 걸고 있지 않아"
                },
                d: 104.1
            },
            {
                t: "It's like I'm washing away my peaceful days",
                tr: {
                    ja: "穏やかな日々が洗い流されていくようだ",
                    ch: "仿佛平静的日子正从我身边流逝",
                    ko: "평온했던 나날들이 씻겨 내려가는 것 같아"
                },
                d: 107.4
            },
            {
                t: "Anyway, anyhow, nothing left of the scene",
                tr: {
                    ja: "どうあれ、どんな形であれ、あの光景にはもう何も残っていない",
                    ch: "无论如何，那片景象都已荡然无存",
                    ko: "어떻게든, 무슨 일이 있었든 그 광경에는 이제 아무것도 남지 않았어"
                },
                d: 110.9
            },
            {
                t: "If you are losing your way, you need some protection",
                tr: {
                    ja: "道を見失いそうなら、身を守るものが必要だ",
                    ch: "如果你迷失了方向，就需要一些保护",
                    ko: "길을 잃어가고 있다면, 너를 지켜줄 무언가가 필요해"
                },
                d: 114.6
            },
            {
                t: "Black tar, it gets you, wherever you go",
                tr: {
                    ja: "黒いタールは、どこへ行こうとお前に襲いかかる",
                    ch: "无论你走到哪里，黑色黏液都会找上你",
                    ko: "검은 타르는 네가 어디로 가든 널 덮쳐 와"
                },
                d: 119.5
            },
            {
                t: "They could find you quickly, it's sticky",
                tr: {
                    ja: "奴らはすぐにお前を見つける、粘りつくから",
                    ch: "它们很快就能找到你，因为那东西黏性十足",
                    ko: "그것들은 널 금방 찾아낼 거야, 끈적거리니까"
                },
                d: 123.3
            },
            {
                t: "However you try to tough it out, you just can't beat them",
                tr: {
                    ja: "どれだけ耐え抜こうとしても、奴らには勝てない",
                    ch: "无论你如何咬牙坚持，都无法战胜它们",
                    ko: "아무리 버텨내려 해도, 넌 결코 그것들을 이길 수 없어"
                },
                d: 128.8
            },
            {
                t: "They said 'seek to find the field'",
                tr: {
                    ja: "「その場所を探し出せ」と彼らは言った",
                    ch: "他们说：「去寻找那片领域」",
                    ko: "그들은 '그 장소를 찾아내라'고 말했어"
                },
                d: 151.5
            },
            {
                t: "So we can sharpen skills",
                tr: {
                    ja: "技を磨くために",
                    ch: "这样我们就能磨练自己的技能",
                    ko: "우리의 실력을 갈고닦을 수 있도록"
                },
                d: 153.1
            },
            {
                t: "But now we can only feel",
                tr: {
                    ja: "けれど今、僕らに感じられるのは",
                    ch: "但如今我们只能感受到",
                    ko: "하지만 이제 우리가 느낄 수 있는 건"
                },
                d: 154.1
            },
            {
                t: "All the pain of the danger being real",
                tr: {
                    ja: "危険が現実であることの痛みだけ",
                    ch: "危险真实存在所带来的所有痛苦",
                    ko: "위험이 현실이라는 사실이 안겨주는 모든 고통뿐"
                },
                d: 155.5
            },
            {
                t: "And we may have to kill just to stay alive",
                tr: {
                    ja: "生き延びるためだけに、殺さなければならないかもしれない",
                    ch: "为了活下去，我们或许不得不杀戮",
                    ko: "살아남기 위해서杀해야 할지도 몰라"
                },
                d: 157.8
            },
            {
                t: "'Cause they've taken away close mates",
                tr: {
                    ja: "親しい仲間たちを奪われてしまったから",
                    ch: "因为他们夺走了我们亲密的伙伴",
                    ko: "그들이 소중한 동료들을 빼앗아 갔으니까"
                },
                d: 159.8
            },
            {
                t: "And we don't know our own fates",
                tr: {
                    ja: "そして自分たちの運命さえ分からない",
                    ch: "而我们也不知道自己的命运将会如何",
                    ko: "우리는 우리 자신의 운명조차 알 수 없어"
                },
                d: 161.2
            },
            {
                t: "We've been tasked to protect and take on ghosts",
                tr: {
                    ja: "幽霊から人々を守り、奴らと戦う任務を与えられた",
                    ch: "我们的任务是保护他人并对抗幽灵",
                    ko: "우리는 유령들로부터 사람들을 지키고 맞서 싸우라는 임무를 받았어"
                },
                d: 162.8
            },
            {
                t: "But now this black tar is new, and the damage is quick",
                tr: {
                    ja: "だが、この黒いタールは未知のもので、被害が広がるのも速い",
                    ch: "但如今这种黑色黏液是全新的威胁，造成破坏的速度也很快",
                    ko: "하지만 이 검은 타르는 처음 보는 것이고, 피해도 빠르게 퍼져"
                },
                d: 165.1
            },
            {
                t: "It moves really fast, plus it covers everything",
                tr: {
                    ja: "動きが非常に速く、しかもあらゆるものを覆い尽くす",
                    ch: "它移动得非常快，而且会覆盖一切",
                    ko: "그것은 엄청나게 빠르게 움직이고, 모든 것을 뒤덮어"
                },
                d: 167.3
            },
            {
                t: "This wasn't in the profile",
                tr: {
                    ja: "こんなことは資料に載っていなかった",
                    ch: "资料中可没有提到这种情况",
                    ko: "이런 내용은 보고서에 없었어"
                },
                d: 169.3
            },
            {
                t: "So now we've got to find a way to win, or we die out",
                tr: {
                    ja: "だから今、勝つ方法を見つけなければ、僕らは全滅する",
                    ch: "所以现在我们必须找到取胜的方法，否则就会灭亡",
                    ko: "그러니 이제 이길 방법을 찾아야 해, 그렇지 않으면 우린 전멸할 거야"
                },
                d: 170.7
            },
            {
                t: "Living life on the run, with a hand on a gun",
                tr: {
                    ja: "銃に手をかけたまま、逃げ続ける日々",
                    ch: "手握枪械，过着不断逃亡的生活",
                    ko: "총에 손을 얹은 채 도망치며 살아가는 나날"
                },
                d: 173.3
            },
            {
                t: "Where's the exits?",
                tr: {
                    ja: "出口はどこだ？",
                    ch: "出口在哪里？",
                    ko: "출구는 어디야?"
                },
                d: 175.3
            },
            {
                t: "We can't go back where we came from",
                tr: {
                    ja: "来た道を戻ることはできない",
                    ch: "我们已经无法回到来时的地方",
                    ko: "우리가 왔던 곳으로는 돌아갈 수 없어"
                },
                d: 176.7
            },
            {
                t: "We can't go back where we came from",
                tr: {
                    ja: "来た道を戻ることはできない",
                    ch: "我们已经无法回到来时的地方",
                    ko: "우리가 왔던 곳으로는 돌아갈 수 없어"
                },
                d: 178.5
            },
            {
                t: "Get armed, don't look back",
                tr: {
                    ja: "武装しろ、振り返るな",
                    ch: "拿起武器，别回头",
                    ko: "무장하고, 뒤돌아보지 마"
                },
                d: 211.3
            },
            {
                t: "Shoot them with your guns, and",
                tr: {
                    ja: "銃で奴らを撃て、そして",
                    ch: "用枪射击它们，然后",
                    ko: "총으로 저것들을 쏴, 그리고"
                },
                d: 215.0
            },
            {
                t: "Get up, don't give up",
                tr: {
                    ja: "立ち上がれ、諦めるな",
                    ch: "站起来，别放弃",
                    ko: "일어나, 포기하지 마"
                },
                d: 218.7
            },
            {
                t: "Shoot them, all the power you've got",
                tr: {
                    ja: "持てる力のすべてで奴らを撃て",
                    ch: "用尽你所有的力量射击它们",
                    ko: "네가 가진 모든 힘을 다해 저것들을 쏴"
                },
                d: 222.1
            },
            {
                t: "Hello? Is this thing on? Am I all alone?",
                tr: {
                    ja: "もしもし？ これ、つながってる？ 僕は一人きりなのか？",
                    ch: "喂？能听见吗？这里只有我一个人吗？",
                    ko: "여보세요? 이거 연결된 건가요? 저 혼자인가요?"
                },
                d: 225.2
            },
            {
                t: "Is anyone there? I need a bigger gun",
                tr: {
                    ja: "誰かいるのか？ もっと強力な銃が必要だ",
                    ch: "有人在吗？我需要一把更强大的枪",
                    ko: "거기 누구 있어? 더 강력한 총이 필요해"
                },
                d: 229.7
            },
            {
                t: "Help if you can, please wake me up",
                tr: {
                    ja: "できるなら助けてくれ、どうか僕を目覚めさせて",
                    ch: "如果可以的话，请帮帮我，求你唤醒我",
                    ko: "가능하다면 도와줘, 제발 나를 깨워줘"
                },
                d: 233.4
            },
            {
                t: "Not to sound cliche, but this world sucks!",
                tr: {
                    ja: "ありきたりな言い方かもしれないけど、この世界は最悪だ！",
                    ch: "虽然这话听起来很老套，但这个世界糟透了！",
                    ko: "진부한 말처럼 들리겠지만, 이 세상은 정말 엉망이야!"
                },
                d: 236.9
            },
            {
                t: "So close, it's a voice I'm hearing",
                tr: {
                    ja: "すぐそばにいるような、そんな声が聞こえる",
                    ch: "那声音如此接近，我听见了它",
                    ko: "바로 곁에 있는 듯한 목소리가 들려"
                },
                d: 239.7
            },
            {
                t: "Overwhelms me, can't stop bleeding",
                tr: {
                    ja: "圧倒されて、血が止まらない",
                    ch: "痛苦淹没了我，鲜血无法止住",
                    ko: "감당할 수 없을 만큼 밀려와, 출혈이 멈추지 않아"
                },
                d: 243.2
            },
            {
                t: "Show me, show me, show me, show me",
                tr: {
                    ja: "見せて、見せて、見せて、見せて",
                    ch: "让我看看，让我看看，让我看看，让我看看",
                    ko: "보여줘, 보여줘, 보여줘, 보여줘"
                },
                d: 247.0
            },
            {
                t: "Sho-o-ow me, show me, in the fog",
                tr: {
                    ja: "見せてよ、霧の中で僕に見せて",
                    ch: "展现给我看，在迷雾之中让我看见",
                    ko: "보여줘, 안개 속에서 내게 보여줘"
                },
                d: 250.6
            },
            {
                t: "How many times you gotta kill your friends?",
                tr: {
                    ja: "あと何度、仲間を殺さなければならないんだ？",
                    ch: "你还要杀死自己的朋友多少次？",
                    ko: "대체 몇 번이나 친구들을 죽여야 하는 거야?"
                },
                d: 254.0
            },
            {
                t: "How do you feel, gotta shoot their head?",
                tr: {
                    ja: "どんな気分だ？ 奴らの頭を撃たなきゃならないなんて",
                    ch: "是什么感受？不得不朝他们的头开枪？",
                    ko: "기분이 어때? 그들의 머리를 쏴야 한다니?"
                },
                d: 257.7
            },
            {
                t: "Just like endless war, war, war...",
                tr: {
                    ja: "まるで終わりのない戦争、戦争、戦争……",
                    ch: "就像一场无尽的战争、战争、战争……",
                    ko: "마치 끝없는 전쟁, 전쟁, 전쟁처럼……"
                },
                d: 260.9
            },
            {
                t: "How do I know? This goddamn stuff is all around",
                tr: {
                    ja: "どうして分かる？ こんな忌々しいものが辺り一面にあるんだ",
                    ch: "我怎么知道？这该死的东西到处都是",
                    ko: "내가 어떻게 알아? 이 빌어먹을 것들이 사방에 널려 있는데"
                },
                d: 268.0
            },
            {
                t: "How can I get out? This nightmare I've gotta escape",
                tr: {
                    ja: "どうすればここから抜け出せる？ この悪夢から逃げなければ",
                    ch: "我该怎样才能逃出去？我必须逃离这场噩梦",
                    ko: "어떻게 빠져나가야 하지? 이 악몽에서 반드시 도망쳐야 해"
                },
                d: 275.2
            },
            {
                t: "You're just screaming, you hear them over and over",
                tr: {
                    ja: "ただ叫び続ける、何度も何度も奴らの声が聞こえる",
                    ch: "你只能不停尖叫，一遍又一遍地听见它们的声音",
                    ko: "그저 비명을 지를 뿐이야, 그것들의 목소리가 계속해서 들려와"
                },
                d: 282.5
            },
            {
                t: "You get running, so we can find a way to get out",
                tr: {
                    ja: "走り出せ、ここから抜け出す方法を見つけるために",
                    ch: "快跑起来，这样我们才能找到逃出去的办法",
                    ko: "어서 달려, 여기서 빠져나갈 방법을 찾을 수 있도록"
                },
                d: 289.7
            },
            {
                t: "We're stuck on a different planet",
                tr: {
                    ja: "僕らは別の惑星に取り残されている",
                    ch: "我们被困在另一个星球上",
                    ko: "우린 다른 행성에 갇혀 있어"
                },
                d: 300.9
            },
            {
                t: "A lot more than we can manage",
                tr: {
                    ja: "僕らの手には負えないほどの脅威",
                    ch: "远远超出了我们的应对能力",
                    ko: "우리가 감당할 수 있는 수준을 훨씬 넘어섰어"
                },
                d: 302.7
            },
            {
                t: "But we gotta keep on standing",
                tr: {
                    ja: "それでも僕らは立ち続けなければならない",
                    ch: "但我们必须继续坚持下去",
                    ko: "그래도 우린 계속 버텨내야 해"
                },
                d: 304.8
            },
            {
                t: "(Standing, standing...)",
                tr: {
                    ja: "（立ち続けて、立ち続けて……）",
                    ch: "（坚持着，坚持着……）",
                    ko: "(계속 버텨, 계속 버텨……)"
                },
                d: 306.6
            },
            {
                t: "We're stuck on a different planet",
                tr: {
                    ja: "僕らは別の惑星に取り残されている",
                    ch: "我们被困在另一个星球上",
                    ko: "우린 다른 행성에 갇혀 있어"
                },
                d: 308.2
            },
            {
                t: "A lot more than we can manage",
                tr: {
                    ja: "僕らの手には負えないほどの脅威",
                    ch: "远远超出了我们的应对能力",
                    ko: "우리가 감당할 수 있는 수준을 훨씬 넘어섰어"
                },
                d: 310.1
            },
            {
                t: "But we gotta keep on sta-a-anding",
                tr: {
                    ja: "それでも僕らは立ち続けなきゃ",
                    ch: "但我们必须继续坚——持下去",
                    ko: "그래도 우린 계속 버텨내야 해"
                },
                d: 312.0
            },
            {
                t: "(Standing, standing...)",
                tr: {
                    ja: "（立ち続けて、立ち続けて……）",
                    ch: "（坚持着，坚持着……）",
                    ko: "(계속 버텨, 계속 버텨……)"
                },
                d: 313.8
            },
            {
                t: "Just want live in peace, yet",
                tr: {
                    ja: "ただ平穏に暮らしたいだけなのに",
                    ch: "明明只是想平静地生活",
                    ko: "그저 평화롭게 살고 싶을 뿐인데"
                },
                d: 315.7
            },
            {
                t: "Black tar's gonna keep us restless",
                tr: {
                    ja: "黒いタールが僕らを休ませてくれない",
                    ch: "黑色黏液让我们永无安宁",
                    ko: "검은 타르가 우릴 계속 불안하게 만들어"
                },
                d: 317.5
            },
            {
                t: "Running just to hold our own breath",
                tr: {
                    ja: "自分の息をつなぐためだけに走り続ける",
                    ch: "为了保住自己的性命而不停奔逃",
                    ko: "그저 살아남기 위해 계속 달려"
                },
                d: 319.3
            },
            {
                t: "(Hold our own breath, hold our own breath...)",
                tr: {
                    ja: "（息をつないで、息をつないで……）",
                    ch: "（屏住呼吸，屏住呼吸……）",
                    ko: "(숨을 붙잡고, 숨을 붙잡고……)"
                },
                d: 320.9
            },
            {
                t: "Just want live in peace, yet",
                tr: {
                    ja: "ただ平穏に暮らしたいだけなのに",
                    ch: "明明只是想平静地生活",
                    ko: "그저 평화롭게 살고 싶을 뿐인데"
                },
                d: 322.8
            },
            {
                t: "Black tar's gonna keep us restless",
                tr: {
                    ja: "黒いタールが僕らを休ませてくれない",
                    ch: "黑色黏液让我们永无安宁",
                    ko: "검은 타르가 우릴 계속 불안하게 만들어"
                },
                d: 324.7
            },
            {
                t: "Running just to keep our own breath",
                tr: {
                    ja: "自分の命をつなぐために走り続ける",
                    ch: "为了维持自己的生命而不断奔跑",
                    ko: "그저 목숨을 부지하려고 계속 달려"
                },
                d: 326.4
            },
            {
                t: "(Keep our own breath, keep our own breath...)",
                tr: {
                    ja: "（命をつないで、命をつないで……）",
                    ch: "（保住性命，保住性命……）",
                    ko: "(목숨을 부지해, 목숨을 부지해……)"
                },
                d: 328.0
            },
            {
                t: "People are dripping black tar",
                tr: {
                    ja: "人々の体から黒いタールが滴り落ちている",
                    ch: "人们的身体正在滴落黑色黏液",
                    ko: "사람들의 몸에서 검은 타르가 흘러내리고 있어"
                },
                d: 330.0
            },
            {
                t: "It's taken a ship down, so far",
                tr: {
                    ja: "これまでに船までも沈めてしまった",
                    ch: "到目前为止，它甚至已经击沉了一艘船",
                    ko: "지금까지 배 한 척마저 침몰시켰어"
                },
                d: 331.7
            },
            {
                t: "Don't wanna lose hope, but here we are",
                tr: {
                    ja: "希望を失いたくはない、それでも僕らはこの有様だ",
                    ch: "不想失去希望，可我们如今却身处这样的境地",
                    ko: "희망을 잃고 싶진 않지만, 우린 지금 이런 상황에 놓여 있어"
                },
                d: 333.7
            },
            {
                t: "Wishing to see the sunrise",
                tr: {
                    ja: "日の出を見たいと願いながら",
                    ch: "渴望看到日出",
                    ko: "해가 떠오르는 모습을 바라며"
                },
                d: 337.1
            },
            {
                t: "But the sun doesn't rise in this sky",
                tr: {
                    ja: "けれど、この空に太陽が昇ることはない",
                    ch: "但这片天空中，太阳永远不会升起",
                    ko: "하지만 이 하늘에는 태양이 떠오르지 않아"
                },
                d: 338.7
            },
            {
                t: "Black tar covers most eyes",
                tr: {
                    ja: "黒いタールがほとんどの人の目を覆っている",
                    ch: "黑色黏液遮蔽了大多数人的双眼",
                    ko: "검은 타르가 대부분의 눈을 뒤덮고 있어"
                },
                d: 340.7
            }
		]
	},
    lyric_re_create: {
		message: "♪ MUSIC [ 神楽ひかり,大場なな : RE:CREATE ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "chikatta yakusoku no tame\n誓(ちか)った約束(やくそく)のため",
                tr: {
                    en: "For the promise we made",
                    ch: "为了我们许下的誓言",
                    ko: "맹세했던 약속을 위해"
                },
                d: 43.1
            },
            {
                t: "ii no kowagaranaide\nいいの、怖(こわ)がらないで",
                tr: {
                    en: "It's okay, don't be afraid",
                    ch: "没关系，不要害怕",
                    ko: "괜찮아, 무서워하지 마"
                },
                d: 53.6
            },
            {
                t: "kamaeta ken ga furuete\n構(かま)えた剣(けん)が震(ふる)えて",
                tr: {
                    en: "The sword in my grasp is trembling",
                    ch: "手中紧握的剑正在颤抖",
                    ko: "겨누고 있는 검이 떨리고"
                },
                d: 64.1
            },
            {
                t: "chiisana kirameki datte\n小(ちい)さなキラめきだって",
                tr: {
                    en: "Even the tiniest glimmer",
                    ch: "即使是微小的光芒",
                    ko: "아주 작은 반짝임이라도"
                },
                d: 74.5
            },
            {
                t: "kanashimi de mawaru sekai ni\n悲(かな)しみで廻(まわ)る世(せ)界(かい)に",
                tr: {
                    en: "In a world revolving in sorrow",
                    ch: "在这个因悲伤而旋转的世界里",
                    ko: "슬픔으로 돌아가는 세상에"
                },
                d: 83.2
            },
            {
                t: "sayonara wo\nさよならを",
                tr: {
                    en: "A farewell",
                    ch: "告别的话语",
                    ko: "작별을"
                },
                d: 90.7
            },
            {
                t: "daiji na hitotachi wo mamotte\n大(だい)事(じ)な人(ひと)たちを守(まも)って",
                tr: {
                    en: "Protecting the people precious to me",
                    ch: "守护那些对我而言重要的人",
                    ko: "소중한 사람들을 지키며"
                },
                d: 92.6
            },
            {
                t: "「soshite nando mo) nando mo\n「そして 何(なん)度(ど)も」何(なん)度(ど)も",
                tr: {
                    en: "「And then, again and again」 Over and over",
                    ch: "「然后一次又一次」一次又一次",
                    ko: "「그리고 몇 번이고」 몇 번이고"
                },
                d: 98.6
            },
            {
                t: "zetsubou no mae de orikaesu\n絶望(ぜつぼう)の前(まえ)で折(お)り返(かえ)す",
                tr: {
                    en: "Turning back before despair",
                    ch: "在绝望面前折返",
                    ko: "절망 앞에서 되돌아가"
                },
                d: 102.1
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: ""
                },
                d: 110.5
            },
            {
                t: "hajimari no otozure wa fui de\n始(はじ)まりの訪(おとず)れは不意(ふい)で",
                tr: {
                    en: "The beginning came unexpectedly",
                    ch: "开始的到来如此突然",
                    ko: "시작은 예고 없이 찾아왔고"
                },
                d: 204.3
            },
            {
                t: "itsu no ma ni unmei wa kawaru\nいつの間(ま)に運命(うんめい)は変(か)わる",
                tr: {
                    en: "Before we know it, fate changes",
                    ch: "不知不觉间，命运已然改变",
                    ko: "어느새 운명은 바뀌어 가"
                },
                d: 208.8
            },
            {
                t: "yubikiri wo shita shunkan\n指(ゆび)切(き)りをした瞬(しゅん)間(かん)",
                tr: {
                    en: "The moment we made our pinky promise",
                    ch: "就在我们拉钩约定的那一刻",
                    ko: "손가락 걸고 약속한 순간"
                },
                d: 213.2
            },
            {
                t: "mezameta no yo\n目覚(めざ)めたのよ",
                tr: {
                    en: "I awakened",
                    ch: "我苏醒了",
                    ko: "나는 눈을 떴어"
                },
                d: 216.1
            },
            {
                t: "「shoujo wa」 arukidasu\n「少(しょう)女(じょ)は」歩(ある)き出(だ)す",
                tr: {
                    en: "「The girl」 begins to walk",
                    ch: "「少女」迈出了脚步",
                    ko: "「소녀는」 걸음을 내딛어"
                },
                d: 218.2
            },
            {
                t: "hitori de wa kanae rarenakutemo...\n一人(ひとり)では叶(かな)えられなくても...",
                tr: {
                    en: "Even if I can't make it come true alone...",
                    ch: "即使独自一人无法实现……",
                    ko: "혼자서는 이룰 수 없더라도..."
                },
                d: 221.0
            }
        ]
	},
    lyric_koi: {
		message: "♪ MUSIC [ 露崎まひる,愛城華恋 : 恋の魔球 ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "chotto matte\nちょっと待(ま)って",
                tr: {
                    en: "Wait a moment",
                    ch: "等一下",
                    ko: "잠깐만 기다려"
                },
                d: 125.2
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: ""
                },
                d: 130.2
            },
            {
                t: "acchi minaide\nあっち見(み)ないで",
                tr: {
                    en: "Don't look over there",
                    ch: "不要看那边",
                    ko: "저쪽을 보지 마"
                },
                d: 146.4
            },
            {
                t: "keien shinaide\n敬遠(けいえん)しないで",
                tr: {
                    en: "Don't avoid me",
                    ch: "不要疏远我",
                    ko: "나를 피하지 말아 줘"
                },
                d: 148.9
            },
            {
                t: "motto massugu\nもっと真(ま)っすぐ",
                tr: {
                    en: "A little more directly",
                    ch: "再坦率一点",
                    ko: "좀 더 솔직하게"
                },
                d: 151.4
            },
            {
                t: "watashi dake wo mitete yo\n私(わたし)だけを見(み)ててよ",
                tr: {
                    en: "Keep your eyes on me alone",
                    ch: "只看着我一个人嘛",
                    ko: "나만 바라봐 줘"
                },
                d: 153.5
            },
            {
                t: "itsumademo\nいつまでも",
                tr: {
                    en: "Forever",
                    ch: "直到永远",
                    ko: "언제까지나"
                },
                d: 156.2
            },
            {
                t: "sono mama de ite ne\nそのままでいてね",
                tr: {
                    en: "Please stay just the way you are",
                    ch: "请保持原来的样子",
                    ko: "그대로 있어 줘"
                },
                d: 157.2
            },
            {
                t: "ano hi no koto wa wasurenai\nあの日(ひ)のことは忘(わす)れない",
                tr: {
                    en: "I'll never forget that day",
                    ch: "我不会忘记那一天",
                    ko: "그날의 일은 잊지 않을 거야"
                },
                d: 161.1
            },
            {
                t: "koi no makyuu kieru makyuu\n恋(こい)の魔(ま)球(きゅう) 消(き)える魔(ま)球(きゅう)",
                tr: {
                    en: "A love-fueled magic pitch, a disappearing pitch",
                    ch: "恋爱的魔球，消失的魔球",
                    ko: "사랑의 마구, 사라지는 마구"
                },
                d: 163.5
            },
            {
                t: "oboeteru desho\n覚(おぼ)えてるでしょ",
                tr: {
                    en: "You remember, don't you?",
                    ch: "你还记得吧？",
                    ko: "기억하고 있지?"
                },
                d: 165.8
            },
            {
                t: "nee\nねえ",
                tr: {
                    en: "Hey",
                    ch: "呐",
                    ko: "있잖아"
                },
                d: 170.0
            },
            {
                t: "mawaru mawaru dyuetto de\nまわるまわるデュエットで",
                tr: {
                    en: "Spinning round and round in a duet",
                    ch: "在双人合唱中不停旋转",
                    ko: "빙글빙글 도는 듀엣으로"
                },
                d: 171.2
            },
            {
                t: "tsukareru made odorimashou\n疲(つか)れるまで踊(おど)りましょう",
                tr: {
                    en: "Let's dance until we're exhausted",
                    ch: "让我们跳舞直到筋疲力尽",
                    ko: "지칠 때까지 춤춰요"
                },
                d: 173.5
            },
            {
                t: "yoru ga akete mahiru ni naru yo\n夜(よる)が明(あ)けて真(ま)昼(ひる)になるよ",
                tr: {
                    en: "The night will break, and become midday",
                    ch: "夜幕散去，转眼便是正午",
                    ko: "밤이 밝아 한낮이 될 거야"
                },
                d: 176.4
            },
            {
                t: "nee\nねえ",
                tr: {
                    en: "Hey",
                    ch: "呐",
                    ko: "있잖아"
                },
                d: 180.7
            },
            {
                t: "karaburi shita toshitemo\n空(から)振(ぶ)りしたとしても",
                tr: {
                    en: "Even if I swing and miss",
                    ch: "即使挥棒落空",
                    ko: "헛스윙을 하더라도"
                },
                d: 181.2
            },
            {
                t: "geemu wa owaranai kara\nゲームは終(お)わらないから",
                tr: {
                    en: "Because the game isn't over",
                    ch: "因为游戏还没有结束",
                    ko: "게임은 아직 끝나지 않았으니까"
                },
                d: 183.3
            },
            {
                t: "sore ga futari no unmei\nそれが二人(ふたり)の運命(うんめい)",
                tr: {
                    en: "That is the destiny of the two of us",
                    ch: "那就是我们两人的命运",
                    ko: "그것이 우리 두 사람의 운명이야"
                },
                d: 186.9
            }
		]
	},
    lyric_aoi: {
		message: "♪ MUSIC [ 結束バンド : 青い春と西の空 ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "8gatsu no aozora\n8月(がつ)の青空(あおぞら)",
                tr: {
                    en: "The blue sky of August",
                    ch: "八月的蓝天",
                    ko: "8월의 푸른 하늘"
                },
                d: 21.2
            },
            {
                t: "kakimazeru mitai ni\nかき混(ま)ぜるみたいに",
                tr: {
                    en: "As if stirring everything together",
                    ch: "就像将一切搅拌在一起",
                    ko: "모든 것을 뒤섞듯이"
                },
                d: 25.0
            },
            {
                t: "tobu tori no nakigoe kikoeteta\n飛(と)ぶ鳥(とり)の鳴(な)き声(ごえ)聞(き)こえてた",
                tr: {
                    en: "I could hear the calls of birds flying by",
                    ch: "听见了飞鸟的鸣叫声",
                    ko: "날아가는 새들의 울음소리가 들려왔어"
                },
                d: 28.6
            },
            {
                t: "asebanda T shatsu\n汗(あせ)ばんだ T シャツ",
                tr: {
                    en: "A sweat-dampened T-shirt",
                    ch: "被汗水浸湿的 T 恤",
                    ko: "땀에 젖은 티셔츠"
                },
                d: 36.0
            },
            {
                t: "mannaka wo tsumande\n真(ま)ん中(なか)をつまんで",
                tr: {
                    en: "Pinching the very center",
                    ch: "捏住正中央",
                    ko: "한가운데를 집어서"
                },
                d: 39.7
            },
            {
                t: "kaze okosu densha ni yurarete\n風(かぜ)起(お)こす電車(でんしゃ)に揺(ゆ)られて",
                tr: {
                    en: "Swaying aboard a train that stirs up the wind",
                    ch: "随着掀起阵阵风的电车摇晃",
                    ko: "바람을 일으키는 전철에 흔들리며"
                },
                d: 43.3
            },
            {
                t: "furamingo iro ni somaru\nフラミンゴ色(いろ)に染(そ)まる",
                tr: {
                    en: "染まりing into flamingo pink",
                    ch: "染上火烈鸟般的粉色",
                    ko: "플라밍고 색으로 물들어"
                },
                d: 50.2
            },
            {
                t: "nishi no sora to watashi\n西(にし)の空(そら)とわたし",
                tr: {
                    en: "The western sky and me",
                    ch: "西边的天空与我",
                    ko: "서쪽 하늘과 나"
                },
                d: 54.2
            },
            {
                t: "chuu mau hokori ga\n宙(ちゅう)舞(ま)う埃(ほこり)が",
                tr: {
                    en: "The dust dancing in the air",
                    ch: "在空中飞舞的尘埃",
                    ko: "허공에 흩날리는 먼지가"
                },
                d: 57.2
            },
            {
                t: "kirakira hansha shiteru\nキラキラ反射(はんしゃ)してる",
                tr: {
                    en: "Is sparkling as it reflects the light",
                    ch: "闪闪发光地反射着光芒",
                    ko: "반짝반짝 빛을 반사하고 있어"
                },
                d: 60.1
            },
            {
                t: "atarimae mitaina kao shite\n当(あ)たり前(まえ)みたいな顔(かお)して",
                tr: {
                    en: "Wearing a face as if it were the most natural thing",
                    ch: "摆出一副理所当然的表情",
                    ko: "당연하다는 듯한 얼굴을 하고"
                },
                d: 69.1
            },
            {
                t: "aoi haru wo kuratte mitanda\n青(あお)い春(はる)を食(く)らってみたんだ",
                tr: {
                    en: "I tried taking a bite out of my youth",
                    ch: "我试着吞下这青涩的青春",
                    ko: "푸른 청춘을 한입 베어 물어 봤어"
                },
                d: 72.7
            },
            {
                t: "amasugite torokesou\n甘(あま)すぎてとろけそう",
                tr: {
                    en: "So sweet that I might melt",
                    ch: "甜得仿佛快要融化",
                    ko: "너무 달아서 녹아 버릴 것 같아"
                },
                d: 76.4
            },
            {
                t: "demo doku ni mo naru kamo\nでも毒(どく)にもなるかも",
                tr: {
                    en: "But it might turn poisonous too",
                    ch: "但也可能变成毒药",
                    ko: "하지만 독이 될지도 몰라"
                },
                d: 80.2
            },
            {
                t: "nobite yuku kage wo fumishimete\n伸(の)びてゆく影(かげ)を踏(ふ)みしめて",
                tr: {
                    en: "Stepping firmly on the shadows growing longer",
                    ch: "踏着逐渐拉长的影子",
                    ko: "점점 길어지는 그림자를 밟으며"
                },
                d: 84.2
            },
            {
                t: "hayaku uchi ni kaerou\n早(はや)くうちに帰(かえ)ろう",
                tr: {
                    en: "Let's hurry home",
                    ch: "我们快点回家吧",
                    ko: "어서 집으로 돌아가자"
                },
                d: 87.3
            },
            {
                t: "sekai wa semai nante ookina uso da\n世(せ)界(かい)は狭(せま)いなんて大(おお)きな嘘(うそ)だ",
                tr: {
                    en: "Saying the world is small is one big lie",
                    ch: "说世界很小，简直是弥天大谎",
                    ko: "세상이 좁다는 건 터무니없는 거짓말이야"
                },
                d: 91.2
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: ""
                },
                d: 98.7
            },
            {
                t: "shashin ni wa utsuranai\n写真(しゃしん)には写(うつ)らない",
                tr: {
                    en: "It won't show up in photographs",
                    ch: "这些无法映入照片之中",
                    ko: "사진에는 담기지 않아"
                },
                d: 113.6
            },
            {
                t: "oto ya koe nioi ga\n音(おと)や声(こえ) 匂(にお)いが",
                tr: {
                    en: "The sounds, voices, and scents",
                    ch: "声音、话语与气味",
                    ko: "소리와 목소리, 냄새가"
                },
                d: 117.2
            },
            {
                t: "ijou jitai zutto torenain da\n異(い)常(じょう)事(じ)態(たい)ずっととれないんだ",
                tr: {
                    en: "This strange state just won't go away",
                    ch: "这种异常状态一直无法消除",
                    ko: "이 이상한 상태가 계속 가시질 않아"
                },
                d: 120.8
            },
            {
                t: "senobi shitsuzukete ta kara\n背伸(せの)びし続(つづ)けてたから",
                tr: {
                    en: "Because I kept trying to act more grown-up",
                    ch: "因为我一直逞强装成熟",
                    ko: "계속 어른스러운 척하며 무리했으니까"
                },
                d: 127.4
            },
            {
                t: "itaku natta tsumazaki\n痛(いた)くなったつま先(さき)",
                tr: {
                    en: "My toes have started to hurt",
                    ch: "开始疼痛的脚尖",
                    ko: "아파지기 시작한 발끝"
                },
                d: 131.9
            },
            {
                t: "hadashi de nekoreba\n裸(はだ)足(し)で寝(ね)転(ころ)べば",
                tr: {
                    en: "If I lie down barefoot",
                    ch: "如果赤着脚躺下来",
                    ko: "맨발로 드러누우면"
                },
                d: 134.7
            },
            {
                t: "tenjou ni ukabu merodii\n天(てん)井(じょう)に浮(う)かぶメロディ",
                tr: {
                    en: "A melody floating on the ceiling",
                    ch: "漂浮在天花板上的旋律",
                    ko: "천장에 떠오르는 멜로디"
                },
                d: 137.7
            },
            {
                t: "atarimae mitaina kao shite\n当(あ)たり前(まえ)みたいな顔(かお)して",
                tr: {
                    en: "Wearing a face as if it were the most natural thing",
                    ch: "摆出一副理所当然的表情",
                    ko: "당연하다는 듯한 얼굴을 하고"
                },
                d: 143.0
            },
            {
                t: "aoi haru wo kuratte shimattan da\n青(あお)い春(はる)を食(く)らってしまったんだ",
                tr: {
                    en: "I've ended up taking a bite out of my youth",
                    ch: "我终究还是吞下了这青涩的青春",
                    ko: "푸른 청춘을 그만 삼켜 버렸어"
                },
                d: 146.5
            },
            {
                t: "shirohata wo kakageteru\n白旗(しろはた)を掲(かか)げてる",
                tr: {
                    en: "I'm raising the white flag",
                    ch: "我举起了白旗",
                    ko: "백기를 들고 있어"
                },
                d: 150.3
            },
            {
                t: "atsukute yakedo shisou\n熱(あつ)くて火傷(やけど)しそう",
                tr: {
                    en: "It's so hot I might get burned",
                    ch: "热得仿佛快要烫伤",
                    ko: "너무 뜨거워서 화상을 입을 것 같아"
                },
                d: 154.0
            },
            {
                t: "usuku naru kage wo mitsumeteta\n薄(うす)くなる影(かげ)を見(み)つめてた",
                tr: {
                    en: "I was gazing at the fading shadows",
                    ch: "我凝望着逐渐变淡的影子",
                    ko: "옅어져 가는 그림자를 바라보고 있었어"
                },
                d: 157.8
            },
            {
                t: "taiyou ga denaito sa\n太陽(たいよう)が出(で)ないとさ",
                tr: {
                    en: "When the sun doesn't come out, you know...",
                    ch: "如果太阳不出来的话……",
                    ko: "태양이 뜨지 않으면 말이야"
                },
                d: 161.4
            },
            {
                t: "daredatte irokoku ikirenai yona\n誰(だれ)だって色(いろ)濃(こ)く生(い)きれないよな",
                tr: {
                    en: "No one can live life in vivid colors all the time",
                    ch: "无论是谁，都无法一直活得浓墨重彩",
                    ko: "누구라도 언제나 선명하게 살아갈 순 없겠지"
                },
                d: 165.2
            }
		]
	},
    lyric_haru: {
		message: "♪ MUSIC [ MyGO!!!!! : 春日影 ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "kajikanda kokoro\n悴(かじか)んだ心(こころ)",
                tr: {
                    en: "A heart grown numb with cold",
                    ch: "被寒冷冻僵的心",
                    ko: "추위에 얼어붙은 마음"
                },
                d: 14.5
            },
            {
                t: "furueru manazashi sekai de\nふるえる眼差(まなざ)し世(せ)界(かい)で",
                tr: {
                    en: "In a world seen through trembling eyes",
                    ch: "在这个映入颤抖目光的世界里",
                    ko: "떨리는 눈빛으로 바라보는 세상에서"
                },
                d: 16.3
            },
            {
                t: "boku wa hitoribocchi datta\n僕(ぼく)はひとりぼっちだった",
                tr: {
                    en: "I was all alone",
                    ch: "我曾经孤身一人",
                    ko: "나는 홀로 외톨이였어"
                },
                d: 21.2
            },
            {
                t: "chiru koto shika shiranai haru wa\n散(ち)ることしか知(し)らない春(はる)は",
                tr: {
                    en: "Spring, which knows nothing but how to fall apart",
                    ch: "只懂得凋零的春天",
                    ko: "지는 것밖에 모르는 봄은"
                },
                d: 24.8
            },
            {
                t: "maitoshi tsumetaku ashirau\n毎年(まいとし) 冷(つめ)たくあしらう",
                tr: {
                    en: "Every year, it treats me coldly",
                    ch: "每年都冷漠地对待我",
                    ko: "매년 차갑게 나를 대하지"
                },
                d: 30.8
            },
            {
                t: "kuragari no naka ippoutsuukou ni tada tada\n暗(くら)がりの中(なか) 一方通行(いっぽうつうこう)にただただ",
                tr: {
                    en: "In the darkness, I simply keep going down a one-way road",
                    ch: "在黑暗中，只是一味地走在单行道上",
                    ko: "어둠 속에서 그저 일방통행으로"
                },
                d: 36.5
            },
            {
                t: "kotoba wo kakinagutte kitai suru dake\n言(こと)葉(ば)を書(か)き殴(なぐ)って期(き)待(たい)するだけ",
                tr: {
                    en: "I just scribble down words and hope for something",
                    ch: "只是胡乱写下文字，满怀期待",
                    ko: "말을 마구 써 내려가며 기대할 뿐"
                },
                d: 43.4
            },
            {
                t: "munashii to wakatte ite mo\nむなしいと分(わ)かっていても",
                tr: {
                    en: "Even though I know it's all in vain",
                    ch: "即使明知这一切都是徒劳",
                    ko: "허무하다는 걸 알고 있어도"
                },
                d: 49.5
            },
            {
                t: "sukui wo motome tsuzuketa\n救(すく)いを求(もと)め続(つづ)けた",
                tr: {
                    en: "I kept searching for salvation",
                    ch: "我始终不断寻求救赎",
                    ko: "계속해서 구원을 바랐어"
                },
                d: 54.5
            },
            {
                t: "「setsunakute itooshii」\n「せつなくて いとおしい」",
                tr: {
                    en: "「So bittersweet, so precious」",
                    ch: "（如此心酸，如此惹人怜爱」",
                    ko: "「애틋하고 사랑스러워」"
                },
                d: 59.0
            },
            {
                t: "ima naraba wakaru ki ga suru\n今(いま)ならば分(わ)かる気(き)がする",
                tr: {
                    en: "I feel like I can understand it now",
                    ch: "感觉现在的我已经能够明白了",
                    ko: "지금이라면 알 수 있을 것 같아"
                },
                d: 62.5
            },
            {
                t: "「shiawase de kuruoshii」\n「しあわせで くるおしい」",
                tr: {
                    en: "「So happy it drives me crazy」",
                    ch: "「幸福得令人心醉神迷」",
                    ko: "「행복해서 미칠 것 같아」"
                },
                d: 66.4
            },
            {
                t: "ano hi nake nakatta boku wo\nあの日(ひ)泣(な)けなかった僕(ぼく)を",
                tr: {
                    en: "The me who couldn't cry that day",
                    ch: "那个在那一天没能哭出来的我",
                    ko: "그날 울지 못했던 나를"
                },
                d: 70.0
            },
            {
                t: "hikari wa yasashiku tsuredatsu yo\n光(ひかり)はやさしく連(つ)れ立(だ)つよ",
                tr: {
                    en: "The light gently walks alongside me",
                    ch: "光芒温柔地陪伴在我身旁",
                    ko: "빛은 다정하게 나와 함께 걸어가"
                },
                d: 73.7
            },
            {
                t: "kumoma wo nutte kirari kirari\n雲(くも)間(ま)をぬってきらりきらり",
                tr: {
                    en: "Glimmering brightly as it slips between the clouds",
                    ch: "穿过云隙，闪闪发光",
                    ko: "구름 사이를 누비며 반짝반짝"
                },
                d: 81.4
            },
            {
                t: "kokoro mitashite wa afure\n心(こころ)満(み)たしては溢(あふ)れ",
                tr: {
                    en: "Filling my heart until it overflows",
                    ch: "填满心房，满溢而出",
                    ko: "마음을 채우고는 넘쳐흘러"
                },
                d: 84.8
            },
            {
                t: "itsushika hoho wo kirari kirari\nいつしか頬(ほお)をきらりきらり",
                tr: {
                    en: "Before I know it, sparkling trails glisten on my cheeks",
                    ch: "不知不觉间，脸颊上闪烁着点点光芒",
                    ko: "어느새 뺨 위로 반짝반짝"
                },
                d: 88.8
            },
            {
                t: "atsuku atsuku nurashite yuku\n熱(あつ)く熱(あつ)く濡(ぬ)らしてゆく",
                tr: {
                    en: "Growing warmer and warmer, leaving me drenched",
                    ch: "越来越炽热地浸湿一切",
                    ko: "뜨겁게, 뜨겁게 적셔 가"
                },
                d: 92.3
            },
            {
                t: "kimi no te wa doushite\n君(きみ)の手(て)はどうして",
                tr: {
                    en: "Why are your hands...",
                    ch: "为什么你的手……",
                    ko: "너의 손은 어째서"
                },
                d: 95.9
            },
            {
                t: "konna ni mo atatakai no?\nこんなにも温(あたた)かいの？",
                tr: {
                    en: "So incredibly warm?",
                    ch: "会如此温暖呢？",
                    ko: "이렇게나 따뜻한 거야?"
                },
                d: 99.7
            },
            {
                t: "nee onegai\nねぇお願(ねが)い",
                tr: {
                    en: "Hey, please",
                    ch: "呐，求求你",
                    ko: "있잖아, 부탁이야"
                },
                d: 103.4
            },
            {
                t: "douka kono mama hanasanaide ite\nどうかこのまま離(はな)さないでいて",
                tr: {
                    en: "Please, don't let go of me; keep holding me like this",
                    ch: "拜托，就这样一直不要放开我",
                    ko: "부디 이대로 놓지 말아 줘"
                },
                d: 105.2
            }
		]
	},
    lyric_iwantyou: {
		message: "♪ MUSIC [ DJMAX : I Want You ~반짝★반짝 Sunshine~ ]",
		style: LYRIC_DEFAULTS_KO,
		lines: [
			{
                t: "neomu maneun sigani heulleotjana\n너무 많은 시간이 흘렀잖아",
                tr: {
                    en: "So much time has passed, hasn't it?",
                    ch: "已经过去了那么多时间，不是吗？",
                    ja: "ずいぶん長い時間が過ぎたよね"
                },
                d: 16.9
            },
            {
                t: "nado moreuge neoreul chatgo isseo\n나도 모르게 너를 찾고 있어",
                tr: {
                    en: "Before I know it, I'm looking for you",
                    ch: "不知不觉间，我一直在寻找你",
                    ja: "いつの間にか君を探している"
                },
                d: 19.9
            },
            {
                t: "sumanheun saram junge boseok gateun\n수많은 사람 중에 보석 같은",
                tr: {
                    en: "Like a jewel among countless people",
                    ch: "如同无数人之中的一颗宝石",
                    ja: "数えきれない人の中で宝石のような"
                },
                d: 22.9
            },
            {
                t: "ne moseumman boyeo\n네 모습만 보여",
                tr: {
                    en: "You're the only one I can see",
                    ch: "我的眼中只有你的身影",
                    ja: "君の姿だけが見える"
                },
                d: 25.8
            },
            {
                t: "neodo aljana nae nuneul bomyeon\n너도 알잖아 내 눈을 보면",
                tr: {
                    en: "You know it too, when you look into my eyes",
                    ch: "你也知道的，只要看着我的眼睛",
                    ja: "君も分かるでしょう、私の目を見れば"
                },
                d: 28.6
            },
            {
                t: "I know you're feeling higher",
                tr: {
                    en: "I know you're feeling higher",
                    ch: "我知道你正感到无比兴奋",
                    ja: "君の気持ちが高まっているのは分かってる"
                },
                d: 31.3
            },
            {
                t: "nunape bichin neoui hayan miso\n눈앞에 비친 너의 하얀 미소",
                tr: {
                    en: "Your bright white smile reflected before my eyes",
                    ch: "映入眼帘的你那洁白笑容",
                    ja: "目の前に映る君の白い笑顔"
                },
                d: 34.7
            },
            {
                t: "neomu hwanhage nunbusyeo\n너무 환하게 눈부셔",
                tr: {
                    en: "It's so radiant, it's dazzling",
                    ch: "如此明亮，令人目眩",
                    ja: "あまりにも眩しく輝いている"
                },
                d: 37.1
            },
            {
                t: "geureoke utji ma\n그렇게 웃지 마",
                tr: {
                    en: "Don't smile like that",
                    ch: "不要那样笑",
                    ja: "そんなふうに笑わないで"
                },
                d: 40.2
            },
            {
                t: "baraman bwado jakku tteollyeo\n바라만 봐도 자꾸 떨려",
                tr: {
                    en: "I keep trembling just by looking at you",
                    ch: "只是看着你，我就忍不住心跳加速",
                    ja: "見つめているだけでドキドキする"
                },
                d: 43.2
            },
            {
                t: "aneun cheok taeyeonhage boji ma\n아는 척 태연하게 보지 마",
                tr: {
                    en: "Don't act like you know and look at me so casually",
                    ch: "别装作什么都知道，还若无其事地看着我",
                    ja: "知っているふりをして平然と見ないで"
                },
                d: 46.2
            },
            {
                t: "imi nado ne maeum da algo isseo\n이미 나도 네 마음 다 알고 있어",
                tr: {
                    en: "I already know all about your feelings too",
                    ch: "其实我也早已明白你的心意",
                    ja: "私ももう君の気持ちを全部知っているよ"
                },
                d: 48.8
            },
            {
                t: "I want you nae gyeote isseojwo\nI want you 내 곁에 있어줘",
                tr: {
                    en: "I want you, stay by my side.",
                    ch: "我想要你，留在我身边吧",
                    ja: "君が欲しい、私のそばにいて"
                },
                d: 53.2
            },
            {
                t: "You're all I need jeo pureun badacheoreom\nYou're all I need 저 푸른 바다처럼",
                tr: {
                    en: "You're all I need, like that blue ocean.",
                    ch: "你就是我的全部，就像那片蔚蓝的大海",
                    ja: "私に必要なのは君だけ、あの青い海のように"
                },
                d: 55.9
            },
            {
                t: "kkeuteopshi nopajineun haneureul\n끝없이 높아지는 하늘을",
                tr: {
                    en: "The sky that stretches endlessly higher",
                    ch: "那片不断向上延伸的天空",
                    ja: "果てしなく高くなっていく空を"
                },
                d: 58.7
            },
            {
                t: "nawa hamkke Come feel my little world\n나와 함께 Come feel my little world",
                tr: {
                    en: "Together with me, come feel my little world.",
                    ch: "和我一起，来感受我的小小世界",
                    ja: "私と一緒に、私の小さな世界を感じて"
                },
                d: 61.9
            },
            {
                t: "I want you nae gyeote isseojwo\nI want you 내 곁에 있어줘",
                tr: {
                    en: "I want you, stay by my side.",
                    ch: "我想要你，留在我身边吧",
                    ja: "君が欲しい、私のそばにいて"
                },
                d: 64.6
            },
            {
                t: "You're all I need jeo pureun badacheoreom\nYou're all I need 저 푸른 바다처럼",
                tr: {
                    en: "You're all I need, like that blue ocean.",
                    ch: "你就是我的全部，就像那片蔚蓝的大海",
                    ja: "私に必要なのは君だけ、あの青い海のように"
                },
                d: 67.3
            },
            {
                t: "kkeuteopshi nopajineun haneureul\n끝없이 높아지는 하늘을",
                tr: {
                    en: "The sky that stretches endlessly higher",
                    ch: "那片不断向上延伸的天空",
                    ja: "果てしなく高くなっていく空を"
                },
                d: 70.5
            },
            {
                t: "nawa hamkke Come on Baby\n나와 함께 Come on Baby",
                tr: {
                    en: "Come on, baby, together with me.",
                    ch: "和我一起，来吧，宝贝",
                    ja: "私と一緒においで、ベイビー"
                },
                d: 73.5
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ja: ""
                },
                d: 78.0
            },
            {
                t: "neowa na danduri\n너와 나 단둘이",
                tr: {
                    en: "Just the two of us, you and me",
                    ch: "只有你和我两个人",
                    ja: "君と私、二人きりで"
                },
                d: 114.4
            },
            {
                t: "idaero majuhago sipeo\n이대로 마주하고 싶어",
                tr: {
                    en: "I want to face you just like this",
                    ch: "我想就这样与你面对面",
                    ja: "このまま君と向き合っていたい"
                },
                d: 117.4
            },
            {
                t: "daeul deuthan neoui maeumsogeul\n닿을 듯한 너의 마음속을",
                tr: {
                    en: "The depths of your heart, almost within reach",
                    ch: "仿佛触手可及的你的内心",
                    ja: "手が届きそうな君の心の中を"
                },
                d: 120.2
            },
            {
                t: "ojik naegeman saljjak boyeojullae\n오직 내게만 살짝 보여줄래",
                tr: {
                    en: "Would you show just a little of it to me alone?",
                    ch: "能不能只稍微展现给我一个人看？",
                    ja: "私だけに少し見せてくれる？"
                },
                d: 122.9
            },
            {
                t: "I want you nae gyeote isseojwo\nI want you 내 곁에 있어줘",
                tr: {
                    en: "I want you, stay by my side.",
                    ch: "我想要你，留在我身边吧",
                    ja: "君が欲しい、私のそばにいて"
                },
                d: 127.4
            },
            {
                t: "You're all I need jeo pureun badacheoreom\nYou're all I need 저 푸른 바다처럼",
                tr: {
                    en: "You're all I need, like that blue ocean.",
                    ch: "你就是我的全部，就像那片蔚蓝的大海",
                    ja: "私に必要なのは君だけ、あの青い海のように"
                },
                d: 130.2
            },
            {
                t: "kkeuteopshi nopajineun haneureul\n끝없이 높아지는 하늘을",
                tr: {
                    en: "The sky that stretches endlessly higher",
                    ch: "那片不断向上延伸的天空",
                    ja: "果てしなく高くなっていく空を"
                },
                d: 133.2
            },
            {
                t: "nawa hamkke Come feel my little world\n나와 함께 Come feel my little world",
                tr: {
                    en: "Together with me, come feel my little world.",
                    ch: "和我一起，来感受我的小小世界",
                    ja: "私と一緒に、私の小さな世界を感じて"
                },
                d: 135.9
            },
            {
                t: "I want you nae gyeote isseojwo\nI want you 내 곁에 있어줘",
                tr: {
                    en: "I want you, stay by my side.",
                    ch: "我想要你，留在我身边吧",
                    ja: "君が欲しい、私のそばにいて"
                },
                d: 139.1
            },
            {
                t: "You're all I need jeo pureun badacheoreom\nYou're all I need 저 푸른 바다처럼",
                tr: {
                    en: "You're all I need, like that blue ocean.",
                    ch: "你就是我的全部，就像那片蔚蓝的大海",
                    ja: "私に必要なのは君だけ、あの青い海のように"
                },
                d: 141.7
            },
            {
                t: "kkeuteopshi nopajineun haneureul\n끝없이 높아지는 하늘을",
                tr: {
                    en: "The sky that stretches endlessly higher",
                    ch: "那片不断向上延伸的天空",
                    ja: "果てしなく高くなっていく空を"
                },
                d: 144.7
            },
            {
                t: "nawa hamkke Come on Baby\n나와 함께 Come on Baby",
                tr: {
                    en: "Come on, baby, together with me.",
                    ch: "和我一起，来吧，宝贝",
                    ja: "私と一緒においで、ベイビー"
                },
                d: 147.7
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: ""
                },
                d: 153.0
            },
            {
                t: "I want you nae gyeote isseojwo\nI want you 내 곁에 있어줘",
                tr: {
                    en: "I want you, stay by my side.",
                    ch: "我想要你，留在我身边吧",
                    ja: "君が欲しい、私のそばにいて"
                },
                d: 173.8
            },
            {
                t: "You're all I need jeo pureun badacheoreom\nYou're all I need 저 푸른 바다처럼",
                tr: {
                    en: "You're all I need, like that blue ocean.",
                    ch: "你就是我的全部，就像那片蔚蓝的大海",
                    ja: "私に必要なのは君だけ、あの青い海のように"
                },
                d: 176.4
            },
            {
                t: "kkeuteopshi nopajineun haneureul\n끝없이 높아지는 하늘을",
                tr: {
                    en: "The sky that stretches endlessly higher",
                    ch: "那片不断向上延伸的天空",
                    ja: "果てしなく高くなっていく空を"
                },
                d: 179.4
            },
            {
                t: "nawa hamkke Come feel my little world\n나와 함께 Come feel my little world",
                tr: {
                    en: "Together with me, come feel my little world.",
                    ch: "和我一起，来感受我的小小世界",
                    ja: "私と一緒に、私の小さな世界を感じて"
                },
                d: 182.3
            }
		]
	},
    lyric_nameless: {
		message: "♪ MUSIC [ 天束 : Nameless Passion(feat.Sennzai) ]",
		style: LYRIC_DEFAULTS_JA,
		lines: [
			{
                t: "Slave grenia",
                translationMode: "en",
                tr: {
                    ja: "絶望を叫べ",
                    ch: "呐喊出你的绝望",
                    ko: "절망을 외쳐라"
                },
                d: 1.1
            },
            {
                t: "Disgrow maila drv",
                translationMode: "en",
                tr: {
                    ja: "変わりゆく意志",
                    ch: "被转化的意志",
                    ko: "변환된 의지"
                },
                d: 3.8
            },
            {
                t: "Feribea nizel duory",
                translationMode: "en",
                tr: {
                    ja: "肉体はすでに中和されてしまった",
                    ch: "躯体已经被中和",
                    ko: "육체는 이미 중화되어 버렸어"
                },
                d: 6.2
            },
            {
                t: "Cralty grenia",
                translationMode: "en",
                tr: {
                    ja: "今この瞬間の自分を叫べ",
                    ch: "呐喊出此刻的自我",
                    ko: "지금의 자신을 외쳐라"
                },
                d: 10.8
            },
            {
                t: "Oveltary miztrv laia",
                translationMode: "en",
                tr: {
                    ja: "展望も終着点も超えて",
                    ch: "超越展望与终点",
                    ko: "전망과 종착점을 뛰어넘어"
                },
                d: 13.2
            },
            {
                t: "kuukyo ni somerareta kokoro\n空虚(くうきょ)に染(そ)められた心(こころ)",
                tr: {
                    en: "A heart consumed by emptiness",
                    ch: "被空虚浸染的心",
                    ko: "공허에 물들어 버린 마음"
                },
                d: 30.7
            },
            {
                t: "toki no ame wa tada\n時(とき)の雨(あめ)はただ",
                tr: {
                    en: "The rain of time simply...",
                    ch: "时光之雨，只是……",
                    ko: "시간의 비는 그저..."
                },
                d: 33.3
            },
            {
                t: "haiiro no sekai kasumaseru dake\n灰色(はいいろ)の世(せ)界(かい) 霞(かす)ませるだけ",
                tr: {
                    en: "Only shrouding the gray world in mist",
                    ch: "只是让灰色的世界愈发朦胧",
                    ko: "잿빛 세상을 그저 희뿌옇게 흐릴 뿐"
                },
                d: 37.3
            },
            {
                t: "kako ni toraware kidzuita\n過去(かこ)に囚(とら)われ気付(きづ)いた",
                tr: {
                    en: "Trapped in the past, I finally realized",
                    ch: "被困在过去的我，终于察觉到了",
                    ko: "과거에 얽매인 채 비로소 깨달았어"
                },
                d: 40.2
            },
            {
                t: "tsuioku no imi mo\n追憶(ついおく)の意味(いみ)も",
                tr: {
                    en: "Even the meaning of those memories",
                    ch: "就连追忆的意义",
                    ko: "추억의 의미조차"
                },
                d: 42.9
            },
            {
                t: "itsunomanika wasureteita\nいつの間(ま)にか忘(わす)れていた",
                tr: {
                    en: "I had forgotten it all without even realizing",
                    ch: "不知不觉间，早已将一切遗忘",
                    ko: "어느새 모든 걸 잊고 있었어"
                },
                d: 46.4
            },
            {
                t: "nigirareta itsuwari no honshou\n握(にぎ)られた偽(いつわ)りの本(ほん)性(しょう)",
                tr: {
                    en: "A false nature held tightly in someone's grasp",
                    ch: "被紧紧攥住的虚假本性",
                    ko: "누군가에게 움켜쥐어진 거짓된 본성"
                },
                d: 49.8
            },
            {
                t: "shiru koto mo nai darou\n知(し)る事(こと)も無(な)いだろう",
                tr: {
                    en: "You'll probably never know",
                    ch: "你大概永远也不会明白吧",
                    ko: "너는 아마 영영 알지 못하겠지"
                },
                d: 52.3
            },
            {
                t: "hansha shita egao sura mo\n反射(はんしゃ)した笑(え)顔(がお)すらも",
                tr: {
                    en: "Even that reflected smile",
                    ch: "就连映出的笑容",
                    ko: "비쳐 보인 그 미소마저"
                },
                d: 55.9
            },
            {
                t: "kasuka ni kagayaita\n微(かす)かに輝(かがや)いた",
                tr: {
                    en: "Shone with a faint glimmer",
                    ch: "也曾微微闪耀",
                    ko: "희미하게나마 빛났어"
                },
                d: 59.0
            },
            {
                t: "nibiiro no namida ni wakare wo tsugete\n鈍色(にびいろ)の涙(なみだ)に別(わか)れを告(つ)げて",
                tr: {
                    en: "Saying goodbye to those gray tears",
                    ch: "向那灰暗的泪水道别",
                    ko: "잿빛 눈물에 작별을 고하고"
                },
                d: 60.8
            },
            {
                t: "kodou ga kasoku suru\n鼓(こ)動(どう)が加(か)速(そく)する",
                tr: {
                    en: "My heartbeat starts to race",
                    ch: "心跳开始加速",
                    ko: "심장 소리가 점점 빨라져"
                },
                d: 66.2
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: ""
                },
                d: 72.7
            },
            {
                t: "shousei no signal\n鐘(しょう)声(せい)のsignal",
                tr: {
                    en: "A signal in the tolling bells",
                    ch: "钟声传来的信号",
                    ko: "종소리가 전하는 신호"
                },
                d: 77.5
            },
            {
                t: "tomadoi to kage no kairou\n戸(と)惑(まど)いと影(かげ)の回廊(かいろう)",
                tr: {
                    en: "A corridor of confusion and shadows",
                    ch: "徘徊在迷惘与阴影交织的回廊",
                    ko: "망설임과 그림자가 드리운 회랑"
                },
                d: 79.1
            },
            {
                t: "iro aseta mirai ni matsu sadame\n色(いろ)褪(あ)せた未(み)来(らい)に待(ま)つ運命(さだめ)",
                tr: {
                    en: "The fate that awaits in a faded future",
                    ch: "褪色的未来中等待着的命运",
                    ko: "빛바랜 미래에 기다리고 있는 운명"
                },
                d: 82.3
            },
            {
                t: "kousai no testament\n光彩(こうさい)のtestament",
                tr: {
                    en: "A testament to the brilliance",
                    ch: "光辉留下的誓言",
                    ko: "찬란한 빛이 남긴 증표"
                },
                d: 86.9
            },
            {
                t: "mou ichido mezameru nara\nもう一(いち)度(ど)目覚(めざ)めるなら",
                tr: {
                    en: "If I could awaken once more",
                    ch: "若能再次醒来",
                    ko: "다시 한번 눈을 뜰 수 있다면"
                },
                d: 88.8
            },
            {
                t: "oboeteite itoshii namae wo\n覚(おぼ)えていて愛(いと)しい名(な)前(まえ)を",
                tr: {
                    en: "Please remember that precious name",
                    ch: "请记住那个珍贵的名字",
                    ko: "사랑스러운 그 이름을 기억해 줘"
                },
                d: 91.7
            },
            {
                t: "wasurenaide anata no kotoba wo\n忘(わす)れないで貴方(あなた)の言(こと)葉(ば)を",
                tr: {
                    en: "Please don't forget the words you once said",
                    ch: "请不要忘记你说过的话",
                    ko: "당신이 했던 말을 잊지 말아 줘"
                },
                d: 96.6
            },
            {
                t: "",
                tr: {
                    en: "",
                    ch: "",
                    ko: ""
                },
                d: 103.0
            },
            {
                t: "kaimei no destiny\n晦冥(かいめい)のdestiny",
                tr: {
                    en: "A destiny shrouded in darkness",
                    ch: "笼罩在黑暗中的命运",
                    ko: "짙은 어둠에 휩싸인 운명"
                },
                d: 120.8
            },
            {
                t: "shousou to akenai yoru\n焦(しょう)燥(そう)と明(あ)けない夜(よる)",
                tr: {
                    en: "Restless longing beneath an endless night",
                    ch: "焦躁不安，以及永不破晓的夜晚",
                    ko: "초조함과 끝내 밝아오지 않는 밤"
                },
                d: 122.4
            },
            {
                t: "iro aseta hoho ni te wo soete\n色(いろ)褪(あ)せた頬(ほほ)に手(て)を添(そ)えて",
                tr: {
                    en: "Gently placing my hand against your pale cheek",
                    ch: "轻轻抚上你那失去光彩的脸颊",
                    ko: "빛을 잃은 네 뺨에 살며시 손을 얹고"
                },
                d: 125.5
            },
            {
                t: "ganbou no testament\n願(がん)望(ぼう)のtestament",
                tr: {
                    en: "A testament to my wishes",
                    ch: "承载心愿的誓言",
                    ko: "간절한 소망을 담은 증표"
                },
                d: 130.3
            },
            {
                t: "mou ichido kikoeru nara\nもう一(いち)度(ど)聞(き)こえるなら",
                tr: {
                    en: "If I could hear it one more time",
                    ch: "若能再次听见那声音",
                    ko: "다시 한번 그 목소리를 들을 수 있다면"
                },
                d: 132.2
            },
            {
                t: "oboeteite watashi no namae wo\n覚(おぼ)えていて私(わたし)の名(な)前(まえ)を",
                tr: {
                    en: "Please remember my name",
                    ch: "请记住我的名字",
                    ko: "부디 내 이름을 기억해 줘"
                },
                d: 134.9
            },
            {
                t: "Cralty grenia",
                translationMode: "en",
                tr: {
                    ja: "今この瞬間の自分を叫べ",
                    ch: "呐喊出此刻的自我",
                    ko: "지금의 자신을 외쳐라"
                },
                d: 140.7
            },
            {
                t: "Oveltary miztrv laia",
                translationMode: "en",
                tr: {
                    ja: "展望も終着点も超えて",
                    ch: "超越展望与终点",
                    ko: "전망과 종착점을 뛰어넘어"
                },
                d: 142.9
            }
		]
	},
    lyric_nameless_ext: {
        message: "♪ MUSIC [ 天束 : Nameless Passion(feat.Sennzai) Extend ver. ]",
        style: LYRIC_DEFAULTS_JA,
        lines: [
            {
                t: "yume ni mita kagayaki terasu futari wa\n夢(ゆめ)に見(み)た輝(かがや)き照(て)らす二人(ふたり)は",
                tr: {
                    en: "The two of us shine with the radiance we dreamed of",
                    ch: "两人闪耀着梦中所见的光辉",
                    ko: "꿈에서 본 찬란한 빛을 비추는 두 사람은"
                },
                d: 1.4
            },
            {
                t: "kanau koto mo naku ochiteiku\n叶(かな)うこともなく堕(お)ちていく",
                tr: {
                    en: "Falling away, with our wish unfulfilled",
                    ch: "愿望未能实现，终究坠落",
                    ko: "바람은 이루어지지 못한 채 추락해 가"
                },
                d: 5.9
            },
            {
                t: "kowareta sekai wa\n壊(こわ)れた世(せ)界(かい)は",
                tr: {
                    en: "This broken world...",
                    ch: "这破碎的世界",
                    ko: "부서진 이 세계는"
                },
                d: 10.6
            },
            {
                t: "dare no mono darou\n誰(だれ)の物(もの)だろう",
                tr: {
                    en: "Whose could it be?",
                    ch: "究竟属于谁呢？",
                    ko: "대체 누구의 것일까"
                },
                d: 12.9
            },
            {
                t: "kodoku no naka watashi wa mezameru...\n孤(こ)独(どく)の中(なか) 私(わたし)は目覚(めざ)める...",
                tr: {
                    en: "I awaken... within the solitude",
                    ch: "我在孤独之中醒来……",
                    ko: "고독 속에서 나는 눈을 떠…"
                },
                d: 15.4
            },
            {
                t: "Slave grenia",
                translationMode: "en",
                tr: {
                    ja: "絶望を叫べ",
                    ch: "呐喊出你的绝望",
                    ko: "절망을 외쳐라"
                },
                d: 22.4
            },
            {
                t: "Disgrow maila drv",
                translationMode: "en",
                tr: {
                    ja: "変わりゆく意志",
                    ch: "被转化的意志",
                    ko: "변환된 의지"
                },
                d: 25.3
            },
            {
                t: "Feribea nizel duory",
                translationMode: "en",
                tr: {
                    ja: "肉体はすでに中和されてしまった",
                    ch: "躯体已经被中和",
                    ko: "육체는 이미 중화되어 버렸어"
                },
                d: 27.8
            },
            {
                t: "Cralty grenia",
                translationMode: "en",
                tr: {
                    ja: "今この瞬間の自分を叫べ",
                    ch: "呐喊出此刻的自我",
                    ko: "지금의 자신을 외쳐라"
                },
                d: 32.3
            },
            {
                t: "Oveltary miztrv laia",
                translationMode: "en",
                tr: {
                    ja: "展望も終着点も超えて",
                    ch: "超越展望与终点",
                    ko: "전망과 종착점을 뛰어넘어"
                },
                d: 34.9
            },
            {
                t: "",
                tr: {
                    ja: "",
                    ch: "",
                    ko: " "
                },
                d: 44.2
            },
            {
                t: "kuukyo ni somerareta kokoro\n空虚(くうきょ)に染(そ)められた心(こころ)",
                tr: {
                    en: "A heart tainted by emptiness",
                    ch: "被空虚浸染的心灵",
                    ko: "공허에 물들어 버린 마음"
                },
                d: 52.4
            },
            {
                t: "toki no ame wa tada\n時(とき)の雨(あめ)はただ",
                tr: {
                    en: "The rain of time simply...",
                    ch: "时间之雨只是……",
                    ko: "시간의 비는 그저…"
                },
                d: 54.9
            },
            {
                t: "haiiro no sekai kasumaseru dake\n灰色(はいいろ)の世(せ)界(かい) 霞(かす)ませるだけ",
                tr: {
                    en: "Only blurring this gray world",
                    ch: "只是让灰色世界变得朦胧",
                    ko: "그저 잿빛 세계를 흐리게 할 뿐"
                },
                d: 58.8
            },
            {
                t: "kako ni toraware kidzuita\n過去(かこ)に囚(とら)われ気付(きづ)いた",
                tr: {
                    en: "Trapped in the past, I came to realize",
                    ch: "被过去束缚时，我才察觉",
                    ko: "과거에 사로잡혀서야 깨달았어"
                },
                d: 61.9
            },
            {
                t: "tsuioku no imi mo\n追憶(ついおく)の意味(いみ)も",
                tr: {
                    en: "Even the meaning of those memories",
                    ch: "就连追忆的意义也",
                    ko: "추억의 의미조차"
                },
                d: 64.5
            },
            {
                t: "itsunomanika wasureteita\nいつの間(ま)にか忘(わす)れていた",
                tr: {
                    en: "I had forgotten before I knew it",
                    ch: "不知不觉间早已遗忘",
                    ko: "어느샌가 잊고 있었어"
                },
                d: 67.8
            },
            {
                t: "nigirareta itsuwari no honshou\n握(にぎ)られた偽(いつわ)りの本(ほん)性(しょう)",
                tr: {
                    en: "A false nature held in someone's grasp",
                    ch: "被掌控的虚假本性",
                    ko: "누군가에게 붙잡힌 거짓된 본성"
                },
                d: 71.4
            },
            {
                t: "shiru koto mo nai darou\n知(し)る事(こと)も無(な)いだろう",
                tr: {
                    en: "You'll never know, will you?",
                    ch: "你大概也不会知晓吧",
                    ko: "너는 알지도 못하겠지"
                },
                d: 74.1
            },
            {
                t: "hansha shita egao sura mo\n反射(はんしゃ)した笑(え)顔(がお)すらも",
                tr: {
                    en: "Even the smile reflected back",
                    ch: "就连映照出的笑容也",
                    ko: "반사되어 비친 미소마저도"
                },
                d: 77.5
            },
            {
                t: "kasuka ni kagayaita\n微(かす)かに輝(かがや)いた",
                tr: {
                    en: "Shone faintly",
                    ch: "曾微微闪耀",
                    ko: "희미하게 빛났어"
                },
                d: 80.5
            },
            {
                t: "nibiiro no namida ni wakare wo tsugete\n鈍色(にびいろ)の涙(なみだ)に別(わか)れを告(つ)げて",
                tr: {
                    en: "Bid farewell to these slate-colored tears",
                    ch: "向这灰暗的泪水告别",
                    ko: "잿빛 눈물에 작별을 고하고"
                },
                d: 82.5
            },
            {
                t: "kodou ga kasoku suru\n鼓(こ)動(どう)が加(か)速(そく)する",
                tr: {
                    en: "My heartbeat quickens",
                    ch: "心跳逐渐加速",
                    ko: "고동이 빨라져"
                },
                d: 87.6
            },
            {
                t: "",
                tr: {
                    ja: "",
                    ch: "",
                    ko: " "
                },
                d: 93.6
            },
            {
                t: "shousei no signal\n鐘(しょう)声(せい)のsignal",
                tr: {
                    en: "A signal in the tolling bells",
                    ch: "钟声响起的信号",
                    ko: "종소리의 신호"
                },
                d: 99.2
            },
            {
                t: "tomadoi to kage no kairou\n戸(と)惑(まど)いと影(かげ)の回廊(かいろう)",
                tr: {
                    en: "A corridor of confusion and shadows",
                    ch: "迷惘与阴影交织的回廊",
                    ko: "망설임과 그림자의 회랑"
                },
                d: 101.0
            },
            {
                t: "iro aseta mirai ni matsu sadame\n色(いろ)褪(あ)せた未(み)来(らい)に待(ま)つ定(さだ)め",
                tr: {
                    en: "A fate awaiting in a faded future",
                    ch: "褪色的未来中等待着的命运",
                    ko: "빛바랜 미래에 기다리는 운명"
                },
                d: 103.8
            },
            {
                t: "kousai no testament\n光彩(こうさい)のtestament",
                tr: {
                    en: "A testament of brilliance",
                    ch: "光彩的誓言",
                    ko: "찬란한 빛의 증표"
                },
                d: 108.6
            },
            {
                t: "mou ichido mezameru nara\nもう一(いち)度(ど)目覚(めざ)めるなら",
                tr: {
                    en: "If I could awaken once more",
                    ch: "若能再次醒来",
                    ko: "다시 한번 눈을 뜰 수 있다면"
                },
                d: 110.1
            },
            {
                t: "oboeteite itoshii namae wo\n覚(おぼ)えていて愛(いと)しい名(な)前(まえ)を",
                tr: {
                    en: "Remember that beloved name",
                    ch: "请记住那个令人怜爱的名字",
                    ko: "사랑스러운 그 이름을 기억해 줘"
                },
                d: 113.5
            },
            {
                t: "wasurenaide anata no kotoba wo\n忘(わす)れないで貴方(あなた)の言(こと)葉(ば)を",
                tr: {
                    en: "Don't forget the words you spoke",
                    ch: "不要忘记你说过的话",
                    ko: "당신의 말을 잊지 말아 줘"
                },
                d: 118.3
            },
            {
                t: "",
                tr: {
                    ja: "",
                    ch: "",
                    ko: " "
                },
                d: 125.0
            },
            {
                t: "Flosen salve our deo",
                translationMode: "en",
                tr: {
                    ja: "悲観に明け暮れた日々の中",
                    ch: "在充满悲观的日子里",
                    ko: "비관으로 얼룩진 나날 속에서"
                },
                d: 143.8
            },
            {
                t: "Nigstorm lacrany",
                translationMode: "en",
                tr: {
                    ja: "冷たい雨は降り止まず",
                    ch: "冰冷的雨仍未停歇",
                    ko: "차가운 비는 그칠 줄 모르고"
                },
                d: 148.1
            },
            {
                t: "Cralty bellze fyden",
                translationMode: "en",
                tr: {
                    ja: "これから先へ進めるだろうか",
                    ch: "我还能继续走向未来吗",
                    ko: "앞으로 나아갈 수 있을까"
                },
                d: 153.3
            },
            {
                t: "Bye miztrv laia",
                translationMode: "en",
                tr: {
                    ja: "終点を越えたその先ならば",
                    ch: "若能抵达终点之外的彼方",
                    ko: "종착점을 넘어선 그 너머라면"
                },
                d: 156.5
            },
            {
                t: "kieru koto no nai kizuato\n消(き)えることのない傷跡(きずあと)",
                tr: {
                    en: "A wound that will never fade",
                    ch: "永不消失的伤痕",
                    ko: "사라지지 않는 상처 자국"
                },
                d: 165.3
            },
            {
                t: "ayamachi sura mada\n過(あやま)ちすらまだ",
                tr: {
                    en: "Even the mistakes, still...",
                    ch: "就连那些过错，也仍然……",
                    ko: "잘못마저도 아직…"
                },
                d: 167.9
            },
            {
                t: "samayou kiri no naka gomakasu dake\n彷徨(さまよ)う霧(きり)の中(なか) 誤魔化(ごまか)すだけ",
                tr: {
                    en: "Only hiding it in the wandering mist",
                    ch: "只是在迷雾中掩饰一切",
                    ko: "헤매는 안개 속에서 그저 얼버무릴 뿐"
                },
                d: 171.6
            },
            {
                t: "kaketa michi tadori shitta\n欠(か)けた道(みち)辿(たど)り知(し)った",
                tr: {
                    en: "Following the broken path, I learned",
                    ch: "沿着残缺的道路，我终于明白",
                    ko: "끊어진 길을 더듬어 가며 깨달았어"
                },
                d: 174.7
            },
            {
                t: "sekai no houkai mo\n世(せ)界(かい)の崩壊(ほうかい)も",
                tr: {
                    en: "Even the world's collapse",
                    ch: "就连世界的崩塌",
                    ko: "세계의 붕괴조차"
                },
                d: 177.3
            },
            {
                t: "itsu no ma ni ka wasureteita\nいつの間(ま)にか忘(わす)れていた",
                tr: {
                    en: "Before I knew it, I had forgotten",
                    ch: "不知不觉间早已忘却",
                    ko: "어느샌가 잊고 있었어"
                },
                d: 180.7
            },
            {
                t: "ikiba motome mi ni matou shoudou\n行(い)き場(ば)求(もと)め身(み)に纏(まと)う衝(しょう)動(どう)",
                tr: {
                    en: "An impulse I wear, searching for somewhere to go",
                    ch: "寻求归处而缠绕全身的冲动",
                    ko: "갈 곳을 찾아 온몸을 휘감는 충동"
                },
                d: 184.3
            },
            {
                t: "shiru koto mo nai darou\n知(し)る事(こと)も無(な)いだろう",
                tr: {
                    en: "You'll never know, will you?",
                    ch: "你大概也不会知晓吧",
                    ko: "너는 알지도 못하겠지"
                },
                d: 186.9
            },
            {
                t: "kawaita namida no imi mo\n乾(かわ)いた涙(なみだ)の意味(いみ)も",
                tr: {
                    en: "Even the meaning of these dried tears",
                    ch: "就连干涸泪水的意义",
                    ko: "말라버린 눈물의 의미조차"
                },
                d: 190.4
            },
            {
                t: "azayaka ni irodoru doukei no naka\n鮮(あざ)やかに彩(いろど)る憧(しょう)憬(けい)の中(なか)",
                tr: {
                    en: "Within vividly colored dreams of longing",
                    ch: "在绚烂多彩的憧憬之中",
                    ko: "선명하게 물드는 동경 속에서"
                },
                d: 193.3
            },
            {
                t: "egaita anata no sugata\n描(えが)いた貴方(あなた)の姿(すがた)",
                tr: {
                    en: "The image of you I once envisioned",
                    ch: "我曾描绘出的你的身影",
                    ko: "내가 그려 왔던 당신의 모습"
                },
                d: 196.9
            },
            {
                t: "kioku no hate\n記(き)憶(おく)の果(は)て",
                tr: {
                    en: "At the edge of memory",
                    ch: "在记忆的尽头",
                    ko: "기억의 끝에서"
                },
                d: 200.5
            },
            {
                t: "kaimei no destiny\n晦冥(かいめい)のdestiny",
                tr: {
                    en: "A destiny shrouded in darkness",
                    ch: "笼罩在黑暗中的命运",
                    ko: "어둠에 잠긴 운명"
                },
                d: 202.3
            },
            {
                t: "shousou to akenai yoru\n焦(しょう)燥(そう)と明(あ)けない夜(よる)",
                tr: {
                    en: "Impatience and an endless night",
                    ch: "焦躁与永不破晓的夜晚",
                    ko: "초조함과 밝아오지 않는 밤"
                },
                d: 204.1
            },
            {
                t: "iro aseta hoho ni te wo soete\n色(いろ)褪(あ)せた頬(ほほ)に手(て)を添(そ)えて",
                tr: {
                    en: "Gently placing my hand on your faded cheek",
                    ch: "轻轻抚上你失去光彩的脸颊",
                    ko: "빛바랜 뺨에 손을 살며시 대고"
                },
                d: 207.2
            },
            {
                t: "ganbou no testament\n願望(がんぼう)のtestament",
                tr: {
                    en: "A testament to my wish",
                    ch: "愿望的誓言",
                    ko: "소망의 증표"
                },
                d: 211.9
            },
            {
                t: "mou ichido kikoeru nara\nもう一(いち)度(ど)聞(き)こえるなら",
                tr: {
                    en: "If I could hear it once more",
                    ch: "若能再次听见",
                    ko: "다시 한번 들을 수 있다면"
                },
                d: 213.7
            },
            {
                t: "oboeteite watashi no namae wo\n覚(おぼ)えていて私(わたし)の名(な)前(まえ)を",
                tr: {
                    en: "Remember my name",
                    ch: "请记住我的名字",
                    ko: "내 이름을 기억해 줘"
                },
                d: 216.7
            },
            {
                t: "kouhai ni furi sosogu\n荒廃(こうはい)に降(ふ)り注(そそ)ぐ",
                tr: {
                    en: "Pouring down upon the desolation",
                    ch: "倾泻在荒芜之上",
                    ko: "황폐한 땅 위로 쏟아져"
                },
                d: 221.9
            },
            {
                t: "kakera tachi wa\n欠片(かけら)たちは",
                tr: {
                    en: "The fragments...",
                    ch: "那些碎片……",
                    ko: "조각들은…"
                },
                d: 224.4
            },
            {
                t: "haiiro no watashi wo terasu hikari\n灰色(はいいろ)の私(わたし)を照(て)らす光(ひかり)",
                tr: {
                    en: "A light that shines on my ashen self",
                    ch: "照亮灰色的我的光芒",
                    ko: "잿빛의 나를 비추는 빛"
                },
                d: 226.7
            },
            {
                t: "rinne ga nemuri ni tsuku toki\n輪(りん)廻(ね)が眠(ねむ)りにつく時(とき)",
                tr: {
                    en: "When reincarnation falls asleep",
                    ch: "当轮回陷入沉睡之时",
                    ko: "윤회가 잠에 빠져들 때"
                },
                d: 232.7
            },
            {
                t: "anata ni tsugeru yo\n貴方(あなた)に告(つ)げるよ",
                tr: {
                    en: "I'll tell you",
                    ch: "我会告诉你",
                    ko: "당신에게 전할게"
                },
                d: 236.3
            },
            {
                t: "wakare no kotoba wo\n別(わか)れの言(こと)葉(ば)を",
                tr: {
                    en: "These words of farewell",
                    ch: "这离别的话语",
                    ko: "이별의 말을"
                },
                d: 238.9
            },
            {
                t: "aa sayounara itooshii hito\n嗚呼(ああ) さようなら 愛(いと)しい人(ひと)",
                tr: {
                    en: "Ah, farewell, my beloved",
                    ch: "啊，再见了，我深爱的人",
                    ko: "아아, 안녕, 사랑하는 사람아"
                },
                d: 243.4
            },
            {
                t: "sekai ga hajimaru sono hi made...\n世(せ)界(かい)が始(はじ)まる その日(ひ)まで...",
                tr: {
                    en: "Until the day the world begins...",
                    ch: "直到世界开始的那一天……",
                    ko: "세계가 시작되는 그날까지…"
                },
                d: 250.7
            },
            {
                t: "Cralty grenia",
                translationMode: "en",
                tr: {
                    ja: "今この瞬間の自分を叫べ",
                    ch: "呐喊出此刻的自我",
                    ko: "지금의 자신을 외쳐라"
                },
                d: 260.6
            },
            {
                t: "Oveltary miztrv laia",
                translationMode: "en",
                tr: {
                    ja: "展望も終着点も超えて",
                    ch: "超越展望与终点",
                    ko: "전망과 종착점을 뛰어넘어"
                },
                d: 262.9
            }
        ]
    }
};

const lyricEnv = {
	busy: false,
	gen: 0,
	x: null, y: null,
	color: null, translationColor: null, bright: null, font: null,
	translationBright: null, translationFont: null, translationSize: null,
	rowFont: null, topFont: null,
	topSize: null, rowSize: null,
	inCls: null, outCls: null,
	cells: [],
};

for (let i = 0; i < MAX_LYRIC_CELLS; i++)
    lyricEnv.cells.push({
        c: "",
        r: "",
        font: null,
        scale: null,
        gap: null,
        w: null,
        rubyWide: null,
        gone: null
    });

let lyricPlayGen = 0;

function MergeObj() {
	const out = {};
	for (let i = 0; i < arguments.length; i++) {
		const src = arguments[i];
		if (!src)
			continue;

		for (const k in src) out[k] = src[k];
	}
	return out;
}

function SetClassRec(l, panelId, env, key, next) {
	if (env[key] === next)
		return;

	SwapClass(l, panelId, env[key], next);
	env[key] = next;
}

function IsKanji(ch) {
	const c = ch.charCodeAt(0);
	return (c >= 0x4E00 && c <= 0x9FFF) || (c >= 0x3400 && c <= 0x4DBF) || c === 0x3005;
}

function ReadKana(s, idx) {
	const open = s.charAt(idx);
	if (open !== "(" && open !== "（")
		return null;

	for (let j = idx + 1; j < s.length; j++) {
		const ch = s.charAt(j);

		if (ch === ")" || ch === "）") {
			const read = s.substring(idx + 1, j);
			return read.length ? { read: read, next: j + 1 } : null;
		}

		if (IsKanji(ch) || ch === "(" || ch === "（" || ch === "\n")
			return null;
	}

	return null;
}

function SplitReading(read, n) {
	const out = [];
	let prev = 0;

	for (let k = 1; k <= n; k++) {
		const cut = Math.ceil((read.length * k) / n);
		out.push(read.substring(prev, cut));
		prev = cut;
	}

	return out;
}

function ParseLyric(text) {
	const all = String(text === undefined || text === null ? "" : text).split("\n");
	const top = all.length ? all[0] : "";
	const body = all.length > 1 ? all[1] : "";

	const cells = [];
	let i = 0;

	while (i < body.length) {
		const ch = body.charAt(i);

		if (IsKanji(ch)) {
			let end = i;
			while (end < body.length && IsKanji(body.charAt(end))) end++;

			const run = body.substring(i, end);
			const kana = ReadKana(body, end);

			if (kana) {
			    if (
				    (run === "一人" && kana.read === "ひとり") ||
                    (run === "二人" && kana.read === "ふたり") ||
                    (run === "今日" && kana.read === "きょう") ||
                    (run === "明日" && kana.read === "あした") ||
                    (run === "明日" && kana.read === "あす") ||
                    (run === "彼方" && kana.read === "かなた") ||
                    (run === "永久" && kana.read === "とわ") ||
                    (run === "風邪" && kana.read === "かぜ") ||
                    (run === "此処" && kana.read === "ここ") ||
                    (run === "部屋" && kana.read === "へや") ||
                    (run === "生命" && kana.read === "いのち") ||
                    (run === "最期" && kana.read === "さいご") ||
                    (run === "彷徨" && kana.read === "さまよ") ||
                    (run === "交響曲" && kana.read === "シンフォニー") ||
                    (run === "嗚呼" && kana.read === "ああ") ||
                    (run === "化獣" && kana.read === "けもの") ||
                    (run === "眼差" && kana.read === "まなざ") ||
                    (run === "骰子" && kana.read === "サイコロ") ||
                    (run === "何故" && kana.read === "なぜ") ||
                    (run === "芝生" && kana.read === "しばふ") ||
                    (run === "火傷" && kana.read === "やけど") ||
                    (run === "貴方" && kana.read === "あなた") ||
                    (run === "運命" && kana.read === "さだめ") ||
                    (run === "欠片" && kana.read === "かけら") ||
                    (run === "景色" && kana.read === "けしき")
				) {
				    cells.push({ c: run.charAt(0), r: kana.read, rubyWide: true });
				    cells.push({ c: run.charAt(1), r: "" });
				} else {
			        const split = SplitReading(kana.read, run.length);
			        for (let k = 0; k < run.length; k++)
			            cells.push({ c: run.charAt(k), r: split[k] });
			    }
			
			    i = kana.next;
			    continue;
			}

			for (let k = 0; k < run.length; k++) cells.push({ c: run.charAt(k), r: "" });
			i = end;
			continue;
		}

		const isAscii = /^[\x20-\x7E]$/.test(ch);

        cells.push({
            c: ch === " " ? "\u2009" : ch,
            r: "",
            naturalWidth: isAscii
        });

        i++;
	}

	return { top: top, body: body, cells: cells };
}

function RubyScalePct(size, capPx, len) {
	if (len <= 0 || capPx <= 0)
		return 100;

	const pct = Math.floor((size * 100) / (len * capPx));
	if (pct > 100)
		return 100;

	return pct < 1 ? 1 : pct;
}

function RubyGapPx(size, gap) {
	if (typeof gap === "number" && gap > 0)
        return Math.min(RUBY_GAP_MAX_PX, Math.round(gap));

	const auto = Math.round(size * 0.09);
	if (auto < 0)
		return 0;
	return auto > RUBY_GAP_MAX_PX ? RUBY_GAP_MAX_PX : auto;
}

function MakeLyricConfig(src) {
	src = src || {};

	const defaults = src.translationMode === "ja"
		? LYRIC_DEFAULTS_JA
		: src.translationMode === "en"
			? LYRIC_DEFAULTS_EN
			: LYRIC_DEFAULTS_KO;

	let subRaw = src.sub === undefined ? defaults.sub : src.sub;
	if (typeof subRaw !== "number" || subRaw <= 0) subRaw = 0;

	const lyricColor = src.color !== undefined
		? ParseColor(src.color)
		: DEFAULT_LYRIC_COLOR;

	return {
		top: src.top === undefined ? "" : String(src.top),
		cells: src.cells || [],
		colorClass: RgbClass(lyricColor),
		x: SnapInt("x", src.x === undefined ? defaults.x : src.x, X_MIN, X_MAX),
		y: SnapInt("y", src.y === undefined ? defaults.y : src.y, Y_MIN, Y_MAX),
		size: SnapInt("size", src.size === undefined ? defaults.size : src.size, SIZE_MIN, SIZE_MAX),
		sub: subRaw > 0 ? SnapInt("sub", subRaw, SIZE_MIN, SIZE_MAX) : 0,
		brightClass: BrightClass(SnapBrightness(src.brightness === undefined ? defaults.brightness : src.brightness)),
		font: src.font || defaults.font,
		hold: typeof src.hold === "number" && src.hold > 0 ? src.hold : (defaults.hold > 0 ? defaults.hold : 3.0),
		fadeInMs: SnapFadeMs("fadeIn", src.fadeIn === undefined ? defaults.fadeIn : src.fadeIn),
		fadeOutMs: SnapFadeMs("fadeOut", src.fadeOut === undefined ? defaults.fadeOut : src.fadeOut),
		ruby: SnapInt("ruby", src.ruby === undefined ? defaults.ruby : src.ruby, 10, 100),
		gap: src.gap === undefined
			? defaults.gap
			: Math.max(0, Math.min(RUBY_GAP_MAX_PX, Math.round(Number(src.gap) || 0))),
	};
}

function SetPlayerLyricTranslation(playerSlot, language) {
    if (playerLyricDisabled[playerSlot]) {
        ApplyPlayerLyricOff(playerSlot);
        return;
    }

    if (!activeLyricLine)
        return;

    const l = GetLayout(true);
    if (!l)
        return;

    const translations = activeLyricLine.tr || {};
    const originalLanguage = activeLyricLine.translationMode;

    let translation = "";

    const hideTranslation =
        (originalLanguage === "ko" && language === "ko") ||
        (originalLanguage === "ja" && language === "ja") ||
        (originalLanguage === "en" && language === "en");

    if (!hideTranslation) {
        translation = translations[language] || "";

    if (!translation.length)
        translation = translations.en || "";
    }

    l.SetDialogVariableStringForPlayer(
        playerSlot,
        LYRIC_TRANSLATION_ID,
        VAR_TRANSLATION,
        translation
    );

    if (lyricPlayerOverrides.indexOf(playerSlot) === -1)
        lyricPlayerOverrides.push(playerSlot);
}

function RefreshPlayerLyricTranslation(playerSlot, language) {
	SetPlayerLyricTranslation(playerSlot, language || "en");
}

function RefreshAllPlayerLyricTranslations() {
	if (!activeLyricLine)
		return;

	for (const player of Instance.GetAllPlayerControllers()) {
		if (!player || !player.IsConnected())
			continue;

		const playerSlot = player.GetPlayerSlot();
		RefreshPlayerLyricTranslation(
			playerSlot,
			playerLanguages[playerSlot] || "en"
		);
	}
}

function ApplyPlayerLyricOff(playerSlot) {
    const l = GetLayout(true);
    if (!l)
        return;

    l.SetDialogVariableStringForPlayer(
        playerSlot, LYRIC_TOP_ID, VAR_TEXT, ""
    );

    for (let i = 0; i < MAX_LYRIC_CELLS; i++) {
        l.SetDialogVariableStringForPlayer(
            playerSlot, LyricBaseId(i), VAR_CHAR, ""
        );
        l.SetDialogVariableStringForPlayer(
            playerSlot, LyricRubyId(i), VAR_RUBY, ""
        );
    }

    l.SetDialogVariableStringForPlayer(
        playerSlot, LYRIC_TRANSLATION_ID, VAR_TRANSLATION, ""
    );

    if (lyricPlayerOverrides.indexOf(playerSlot) === -1)
        lyricPlayerOverrides.push(playerSlot);
}

function ClearPlayerLyricTextOverride(playerSlot) {
    const l = GetLayout(true);
    if (!l)
        return;

    l.SetDialogVariableStringForPlayer(
        playerSlot, LYRIC_TOP_ID, VAR_TEXT, undefined
    );

    for (let i = 0; i < MAX_LYRIC_CELLS; i++) {
        l.SetDialogVariableStringForPlayer(
            playerSlot, LyricBaseId(i), VAR_CHAR, undefined
        );
        l.SetDialogVariableStringForPlayer(
            playerSlot, LyricRubyId(i), VAR_RUBY, undefined
        );
    }
}

function ClearPlayerLyricTranslation(playerSlot) {
	const index = lyricPlayerOverrides.indexOf(playerSlot);
	if (index === -1)
		return;

	const l = GetLayout(true);
	if (l) {
		l.SetDialogVariableStringForPlayer(
			playerSlot,
			LYRIC_TRANSLATION_ID,
			VAR_TRANSLATION,
			undefined
		);
	}

	lyricPlayerOverrides.splice(index, 1);
}

function ClearAllPlayerLyricTranslations() {
	while (lyricPlayerOverrides.length)
		ClearPlayerLyricTranslation(lyricPlayerOverrides[0]);
}

function ShowLyric(src) {
	const l = GetLayout(true);
	if (!l)
		return null;

	src = src || {};
	activeLyricLine = src;

	const parsed = ParseLyric(src.text === undefined ? "" : src.text);
	const cells = src.cells && src.cells.length ? src.cells : parsed.cells;
	const top = src.top === undefined ? parsed.top : String(src.top);

	const cfg = MakeLyricConfig(src);

	lyricEnv.gen++;
	lyricEnv.busy = true;

	SetClassRec(l, LYRIC_WRAP_ID, lyricEnv, "x", XClass(cfg.x));
	SetClassRec(l, LYRIC_WRAP_ID, lyricEnv, "y", YClass(cfg.y));
	SetClassRec(l, LYRIC_BOX_ID, lyricEnv, "color", cfg.colorClass);
	SetClassRec(l, LYRIC_BOX_ID, lyricEnv, "bright", cfg.brightClass);
	SetClassRec(l, LYRIC_BOX_ID, lyricEnv, "font", cfg.font);
	SetClassRec(l, LYRIC_ROW_ID, lyricEnv, "rowFont", cfg.font);
	SetClassRec(l, LYRIC_TOP_ID, lyricEnv, "topFont", cfg.font);

	SetClassRec(l, LYRIC_TRANSLATION_ID, lyricEnv, "translationColor", cfg.colorClass);
	SetClassRec(l, LYRIC_TRANSLATION_ID, lyricEnv, "translationBright", cfg.brightClass);
	SetClassRec(l, LYRIC_TRANSLATION_ID, lyricEnv, "translationFont", cfg.font);
	SetClassRec(l, LYRIC_TRANSLATION_ID, lyricEnv, "translationSize", SizeClass(cfg.size));

	const topSize = cells.length && cfg.sub > 0 ? cfg.sub : cfg.size;

	SetClassRec(l, LYRIC_TOP_ID, lyricEnv, "topSize", SizeClass(topSize));
	SetClassRec(l, LYRIC_ROW_ID, lyricEnv, "rowSize", SizeClass(cfg.size));

	const capPx = Math.max(RUBY_MIN_PX, Math.min(RUBY_MAX_PX, Math.floor((cfg.size * cfg.ruby) / 100)));
	const gapCls = RubyGapClass(RubyGapPx(cfg.size, cfg.gap));

	l.SetDialogVariableString(LYRIC_TOP_ID, VAR_TEXT, top);

	for (let i = 0; i < MAX_LYRIC_CELLS; i++) {
		const e = lyricEnv.cells[i];
		const cell = i < cells.length ? cells[i] : null;
		const ch = cell ? cell.c : "";
		const read = cell ? cell.r : "";

		l.SetDialogVariableString(LyricBaseId(i), VAR_CHAR, ch);
		l.SetDialogVariableString(LyricRubyId(i), VAR_RUBY, read);

		const rubyWidth = cell && cell.rubyWide
    		? cfg.size * 2
    		: cfg.size;

		const pct = read
    		? RubyScalePct(rubyWidth, capPx, read.length)
    		: 100;

		SetClassRec(l, LyricRubyId(i), e, "font", read ? RubyFontClass(capPx) : null);
		SetClassRec(l, LyricRubyId(i), e, "scale", read && pct < 100 ? RubyScaleClass(pct) : null);
		SetClassRec(l, LyricRubyId(i), e, "gap", read ? gapCls : null);
		SetClassRec(l, LyricRubyBoxId(i), e, "rubyWide", cell && cell.rubyWide ? "gt-lyr-rbox-wide" : null);

		const cellWCls = RubyCellWidthClass(cfg.size);
		const naturalWidth = !!(cell && cell.naturalWidth);
		const isSpace = ch === "\u2009" || ch === " ";

		SetClassRec(l, LyricCellId(i), e, "w", ch ? (isSpace ? "gt-lyr-cell-space" : (naturalWidth ? null : cellWCls)) : null);
		SetClassRec(l, LyricCellId(i), e, "spacing", naturalWidth && !isSpace ? "gt-lyr-cell-spacing" : null);
		SetClassRec(l, LyricCellId(i), e, "gone", ch ? null : LYRIC_GONE_CLASS);

		e.c = ch;
		e.r = read;
	}

	RefreshAllPlayerLyricTranslations();

    for (const slot in playerLyricDisabled) {
        if (playerLyricDisabled[slot])
            ApplyPlayerLyricOff(Number(slot));
    }

	SetClassRec(l, LYRIC_BOX_ID, lyricEnv, "outCls", null);
	SetClassRec(l, LYRIC_BOX_ID, lyricEnv, "inCls", InClass(cfg.fadeInMs));

	const gen = lyricEnv.gen;
	const fadeOutSec = cfg.fadeOutMs / 1000;

	Instance.Delay(cfg.fadeInMs / 1000 + cfg.hold).then(() => {
		if (!lyricEnv.busy || lyricEnv.gen !== gen)
			return;

		const l2 = GetLayout(true);
		if (!l2)
			return;

		SetClassRec(l2, LYRIC_BOX_ID, lyricEnv, "inCls", null);
		SetClassRec(l2, LYRIC_BOX_ID, lyricEnv, "outCls", OutClass(cfg.fadeOutMs));

		Instance.Delay(fadeOutSec + 0.1).then(() => {
			if (!lyricEnv.busy || lyricEnv.gen !== gen)
				return;

			const l3 = GetLayout(true);
			if (l3) SetClassRec(l3, LYRIC_BOX_ID, lyricEnv, "outCls", null);

			lyricEnv.busy = false;
		});
	});

	return cfg;
}

function ClearLyric(instant) {
	activeLyricLine = null;
	ClearAllPlayerLyricTranslations();

	const l = GetLayout(true);
	if (!l)
		return;

	lyricEnv.gen++;
	lyricEnv.busy = false;

	if (!instant) {
		SetClassRec(l, LYRIC_BOX_ID, lyricEnv, "inCls", null);
		SetClassRec(l, LYRIC_BOX_ID, lyricEnv, "outCls", OutClass(200));
		return;
	}

	SetClassRec(l, LYRIC_BOX_ID, lyricEnv, "inCls", null);
	SetClassRec(l, LYRIC_BOX_ID, lyricEnv, "outCls", null);

	for (let i = 0; i < MAX_LYRIC_CELLS; i++) {
		const e = lyricEnv.cells[i];

		SetClassRec(l, LyricCellId(i), e, "gone", LYRIC_GONE_CLASS);
		SetClassRec(l, LyricCellId(i), e, "w", null);
		SetClassRec(l, LyricRubyId(i), e, "font", null);
		SetClassRec(l, LyricRubyId(i), e, "scale", null);
		SetClassRec(l, LyricRubyId(i), e, "gap", null);
		SetClassRec(l, LyricRubyBoxId(i), e, "rubyWide", null);

		e.c = "";
		e.r = "";
	}
}

function StopLyrics(instant) {
	lyricPlayGen++;
	ClearLyric(instant === true);
}

function PlayLyrics(name) {
    const key = String(name === undefined || name === null ? "" : name).toLowerCase();
    const set = LYRICS[key];

    if (!set) {
        return false;
    }

	StopLyrics(true);

	const gen = lyricPlayGen;
	const lines = set.lines || [];
	const style = set.style || {};

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const at = typeof line.d === "number" ? line.d : 0;
		const next = i + 1 < lines.length && typeof lines[i + 1].d === "number"
			? lines[i + 1].d
			: at + 6.0;

		Instance.Delay(Math.max(0, at)).then(() => {
			if (gen !== lyricPlayGen)
				return;

			const fadeIn = typeof style.fadeIn === "number" ? style.fadeIn : 1.0;
			const fadeOut = typeof style.fadeOut === "number" ? style.fadeOut : 1.0;

			const hold = Math.max(0, next - at - fadeIn - fadeOut);

			ShowLyric(MergeObj(style, line, {
			    fadeIn: fadeIn,
			    fadeOut: fadeOut,
			    hold: hold,
			    text: line.t,
			    translationMode: line.translationMode || style.language
			}));
		});
	}
	return true;
}

const playerLanguages = {};

Instance.OnPlayerConnect((event) => {
    if (!event.player)
        return;

    const playerSlot = event.player.GetPlayerSlot();

    delete playerLanguages[playerSlot];
    delete playerLyricDisabled[playerSlot];

    ClearPlayerLyricTextOverride(playerSlot);
    ClearPlayerLyricTranslation(playerSlot);

    if (activeLyricLine)
        RefreshPlayerLyricTranslation(playerSlot, "en");
});

Instance.OnPlayerDisconnect((event) => {
    const playerSlot = event.playerSlot;

    delete playerLanguages[playerSlot];
    delete playerLyricDisabled[playerSlot];

    ClearPlayerLyricTextOverride(playerSlot);
    ClearPlayerLyricTranslation(playerSlot);
});

Instance.OnPlayerChat((event) => {
    if (!event.player)
        return;

    const command = String(event.text).trim().toLowerCase();
    const playerSlot = event.player.GetPlayerSlot();

    if (command === "!lyric_off") {
        if (playerLyricDisabled[playerSlot])
            return;

        playerLyricDisabled[playerSlot] = true;
        ApplyPlayerLyricOff(playerSlot);
        return;
    }

    const languageCommands = {
        "!lyric_en": "en",
        "!lyric_ja": "ja",
        "!lyric_jp": "ja",
        "!lyric_ch": "ch",
        "!lyric_cn": "ch",
        "!lyric_ko": "ko",
        "!lyric_kr": "ko",
    };

    const language = languageCommands[command];
    if (!language)
        return;

    if ((playerLanguages[playerSlot] || "en") === language)
        return;

    playerLanguages[playerSlot] = language;
    RefreshPlayerLyricTranslation(playerSlot, language);
});

function TryLyricStartup(attempt) {
    const l = GetLayout(true);

    if (l) {
        ClearLyric(true);
        return;
    }

    if (attempt < 20)
        Instance.Delay(0.1).then(() => TryLyricStartup(attempt + 1));
}

TryLyricStartup(0);

for (const [name, data] of Object.entries(LYRICS)) {
    Instance.OnScriptInput(name, () => {
        PlayLyrics(name);

        if (data.message)
            Console.ServerCommand(`say ${data.message}`);
    });
}

Instance.OnScriptInput("lyric_stop", () => StopLyrics(true));

Instance.OnRoundStart(() => StopLyrics(true));

Instance.OnScriptReload({
    before: () => StopLyrics(true),
});