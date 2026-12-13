<img width="905" height="284" alt="image" src="https://github.com/user-attachments/assets/c506fd5f-0287-4008-8511-9ae54fcf4349" /># CS2 Zombie Escape Stripper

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
## Lyrics

For maps that contain music, the song title, artist, and lyrics have been added for display.

Both the original lyrics and their romanized version are displayed. This feature is implemented through the `custom_hud_layout` entity.

<img width="905" height="284" alt="Lyrics" src="https://github.com/user-attachments/assets/660583af-e420-4772-9de5-dc42576c8567" />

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

To use this feature, set the SetValueTest value of lyric_toggle to "1".

You will also need the following three files:

* `custom_lyric.vxml_c`
* `custom_lyric.vcss_c`
* `custom_lyric.vjs_c`

The file paths for each file are as follows:

`panorama/layout/custom_game/custom_lyric.vxml_c`
`panorama/styles/custom_game/custom_lyric.vcss_c`
`scripts/vscripts/custom_lyric.vjs_c`

**_NOTE:_** If this value is not changed, the default Disable setting will be applied.

## Lua Script

Lua script functionality has been implemented to work without requiring any Lua script execution plugins.

* `logic_script`
* `RunScriptCode`
* `CallScriptFunction`

This feature is applied to all Stripper configurations whose commit messages contain `Lua Script`.

## Bug Fixes

Various bugs present in the map have been fixed.

This feature is applied to all Stripper configurations whose commit messages contain `Fix Bug`.
