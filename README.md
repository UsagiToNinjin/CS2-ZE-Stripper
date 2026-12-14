#  CS2 ZE Stripper

This Stripper configuration was created to improve gameplay convenience.
> [!NOTE]
> A dedicated plugin is required to use this feature.
https://github.com/Source2ZE/StripperCS2

## Translation

Maps that display in-game messages in languages other than English have been modified to support multiple languages

Supported entities:

* `point_servercommand (say)`
* `point_worldtext`
* `env_hudhint`

This feature is only available for Stripper configurations whose commit messages contain keywords such as `Translation`.

```jsonc
{
    "outputname": "OnMapSpawn",
    "targetname": "language_case",
    "inputname": "InValue",
    "overrideparam": "en", // English:"en" | 日本語:"jp" | 한국어:"kr"
    "delay": 0.0,
    "timestofire": -1
}
```
**_NOTE:_** If this value is not changed, the default English setting will be applied.

## Lua Script

Lua script functionality has been implemented to work without requiring any Lua script execution plugins.

* `logic_script`
* `RunScriptCode`
* `CallScriptFunction`

This feature is applied to all Stripper configurations whose commit messages contain `Lua Script`.

> [!WARNING]
> If the commit contains the term `cs_script`, the `.vjs_c` file will be used.

## Lyrics

> [!NOTE]
> A dedicated plugin is required to use this feature.
https://github.com/Source2ZE/MultiAddonManager

For maps that contain music, the song title, artist, and lyrics have been added for display.

Both the original lyrics and their romanized Translation are displayed. This feature is implemented through the `custom_hud_layout` entity.

This feature is only available for Stripper configurations whose commit messages contain keywords such as `Lyrics`.

```jsonc
{
    "outputname": "OnMapSpawn",
    "targetname": "lyric_toggle",
    "inputname": "SetValueTest",
    "overrideparam": "0", // Enable:1, Disable:0
    "delay": 0.0,
    "timestofire": -1
}
```
**_NOTE:_** If this value is not changed, the default Disable setting will be applied.

You will also need the following three files:

* `custom_lyric.vxml_c`
* `custom_lyric.vcss_c`
* `custom_lyric.vjs_c`

The file paths for each file are as follows:

`panorama/layout/custom_game/custom_lyric.vxml_c`
`panorama/styles/custom_game/custom_lyric.vcss_c`
`scripts/vscripts/custom_lyric.vjs_c`


<img width="905" height="284" alt="Lyrics" src="https://github.com/user-attachments/assets/660583af-e420-4772-9de5-dc42576c8567" />

## Bug Fixes

Various bugs present in the map have been fixed.

This feature is applied to all Stripper configurations whose commit messages contain `Fix Bug`.

## Valve Update History

Various bugs caused by Valve updates are documented in chronological order

**_2025-07-28_**
* `trigger_gravity` logic bug


**_2025-08-01_**
* `post_processing_volume` logic bug
* screen particle(`info_particle_system` `env_particle_glow`) bug


**_2026-01-21_**
* `func_door_rotating` rotation direction bug
* `rendermode` bug


**_2026-04-20_**
* Items are slightly elevated
* `info_particle_system` and `env_particle_glow` to become invisible or turn black


**_2026-08-24_**
* If `env_beam` or `env_laser` doesn't have a parent, the map will crash


**_2026-09-22_**
* case keyvalue in `logic_case` no longer recognizes integer values
* `soundevent` errors in the console


**_2026-10-23_**
* map crashes if the weapon keyvalue in `game_player_equip` contains a wildcard
