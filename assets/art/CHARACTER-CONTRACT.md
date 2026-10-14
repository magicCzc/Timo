# 苔米角色锁定契约 · CHARACTER-CONTRACT

> **唯一目的**：任何新立绘 / 抠图，都必须由**同一参考图 + 同一正向 prompt + 同一负面词**生成。
> 换人接手也不会画出第二只苔米。关联 `docs/DESIGN-SOWII.md` §2。
> **前身坑**：`assets/char/*` 曾被"白底假抠图"污染，本契约 §6 用断言杜绝复发。

---

## 1. 参考图（source of truth）

| 文件 | 角色 | 用途 |
|---|---|---|
| `assets/art/timo-mood-flat.jpg` | 心情立绘·平淡 | 身份锚 + flat 抠图输入 |
| `assets/art/timo-mood-good.jpg` | 心情立绘·不错 | good 抠图输入 |
| `assets/art/timo-mood-great.jpg` | 心情立绘·很好 | great 抠图输入 |
| `assets/art/timo-mood-low.jpg` | 心情立绘·低落 | low 抠图输入 |
| `assets/art/CHARACTER-REF.png` | 正面 neutral 透明底基准图 | **身份锚**（新增姿态一律先对齐它） |
| `assets/char/timo-cut-{flat,good,great,low}.png` | 透明底抠图 | 仅贴纸用，由参考图派生 |

> ⚠️ **本体内部就不一致**（2026-10-14 逐张核实）：4 张立绘里 `flat / good / low` **都没有嘴**，
> **只有 `great` 画了一个露牙的笑**。本契约据此**统一为"全无嘴"**（见 §2.1-5）。

## 2. 视觉规格（钉死，禁止自由发挥）

| 维度 | 规格 |
|---|---|
| 形态 | **单一圆球形身体，无外露四肢**（球体即全身），略扁的正圆 |
| 材质 | 密集苔藓绒毛，纤维 2–4px 表观；湿润带露珠反光；非塑料、非平滑毛毡 |
| 主体色 | 苔绿 / 橄榄（实测 `timo-mood-good` 圆蒙版）：暗部 `#121206`–`#2B2D20`、中间调 `#363016`、受光暖卡其绿 `#948367`。各 mood 光照不同（`low` 雨中偏冷偏暗） |
| 眼睛 | 两只**圆润大眼**，**直接嵌在绒毛里**：虹膜**暖棕 / 琥珀**（实测最暖 `#C5AC6C`）、瞳孔近黑 `#000100`、**一颗大颗白色高光**；**无眼白框、无眉毛、无眼睑线**（`flat` 靠上眼睑半睁、`low` 靠泪光表达） |
| 头顶嫩芽 | 一支两叶，实测浅鼠尾草绿 `#B0BA95` → `#BBC5AA`；叶脉清晰、略外张；无花无果 |
| 光 | 柔和散射顶光 + 逆光边缘光；浅景深；**禁硬阴影、禁 vignette** |
| **嘴（硬规则）** | **无嘴**：无唇、无齿、无口缝、无咧嘴笑。**任何立绘 / 抠图都不画嘴** |
| 情绪语言 | **只靠眼睛 + 姿态 + 嫩叶 + 道具（泪滴 / 光影）** 表达；不用眉、不用手势、更不用嘴 |

> ⚠️ 修正：`docs/DESIGN-SOWII.md` §2 旧描述写"短手短脚"，与现有 4 张立绘（均是**无四肢**的纯球体）矛盾。
> **以现有立绘为准（无四肢）**。若要给苔米加手脚，须先改本契约并重生成**全部**立绘。

### 2.1 为什么**必须无嘴**（不是审美偏好，是 IP 设计硬规律）

1. **情绪投射 / 空白画布**：三丽鸥官方对 Hello Kitty 无嘴的解释是"让看的人把自己的感情投射上去——你开心她在笑，你难过她陪你悲伤，她用心沟通、不受任何语言束缚"。
   反面推理同样成立：**一张焊死的笑脸，在用户低落的那天会刺眼**。苔米是陪伴型数字生命，不能预设情绪。
2. **恐怖谷**：写实 3D 毛绒 + **人形嘴 / 牙齿** =《刺猬索尼克》2019 首支预告同一翻车路径
   （"unnervingly humanoid teeth" → nightmare fuel → 派拉蒙花约 500 万美元、延期三个月重做；
   修正方向正是"眼睛更大、牙齿更少露"）。**拟人的嘴与写实质感天然冲突**。
3. **同类成功 IP 都是少口/无口**：泡泡玛特 Molly 是"**无口女孩**"（只能从表情猜情绪）；
   Crybaby 被特意设为"无性别、**不说话**"，只靠含泪大眼睛表达。
   （Labubu 的九颗尖牙是**非人的锯齿牙 / 丑萌反叛人设**，不构成"可以画人形嘴"的反例。）
4. **自家规约本就禁**：`DESIGN-SOWII.md` §2 明确"不做：**人脸 / 手指 / 衣服 / 惊悚或拟人化表情**"——
   **拟人化的嘴已属违规**。曾经出现的嘴是执行偏差，已由此规则钉死。
5. **对标 sowii 的直接证据**：sowii 的秀秀（写实毛绒蘑菇）本身同样**没有嘴**——两只黑豆眼 + 腮红，
   情绪全靠眼神、姿态、场景与道具。**"无嘴"不是我们的特例，而是这条美术路线（sowii 语法）的通行做法。**
6. **本体自身的印证**：苔米 4 张立绘里只有 `great` 画了嘴，其余三张都没有——**同一套角色内部就已经不一致**。
   本次统一为"全无嘴"：`great` 的喜悦改由**眼睛更亮更大 + 嫩叶扬起 + 边缘光更强**表达。

## 3. 锁定正向 Prompt（复制即用，勿改）

```
Timo — a single round ball creature made entirely of dense fuzzy moss, olive-green fibrous tufts,
two round glossy warm-brown eyes embedded directly in the moss, each with one large bright white
highlight and NO eyelids and NO eye whites, a small two-leaf sprout
growing from the crown, moist dewdrop speckles, plush realistic 3D render, macro photography look,
soft diffused top light with subtle back rim light, shallow depth of field, cute gentle expression,
NO MOUTH at all — no lips, no teeth, no mouth line, completely mouthless,
centered, full body, generous margin
```

## 4. 锁定负面词（勿删）

```
human face, human skin, human hands, fingers, arms, legs, feet, clothes, hat, accessories,
mouth, lips, teeth, tongue, grin, smile, smirk, open mouth, laughing, human mouth, human teeth,
text, letters, speech bubble, caption, watermark, signature, logo, frame,
flat 2D illustration, cel-shaded anime, cartoon outline, plastic smooth surface, low-poly,
hard edges, harsh shadow, drop shadow, vignette, ground contact,
second creature, multiple creatures, extra eyes, extra teeth, fangs, claws,
horror, scary, menacing, makeup
```

## 5. 情绪变体后缀（叠加在 §3 之后）

**所有后缀一律以 `no mouth, no lips, no teeth` 收尾。** 情绪靠眼睛 / 嫩叶 / 姿态 / 道具表达。

| mood | 后缀 | 对应立绘 |
|---|---|---|
| `flat` | `half-lidded calm droopy eyes, neutral quiet gaze, leaves at rest` | timo-mood-flat |
| `good` | `slightly wider open eyes with a brighter catchlight, leaves perked up` | timo-mood-good |
| `great` | `big wide sparkling eyes with large highlights, leaves upright and raised, brighter rim light` | timo-mood-great |
| `low` | `big glossy teary eyes with one teardrop, drooping leaves, body slightly slumped` | timo-mood-low |

## 6. 真透明抠图流程（禁止白底假抠）

1. **图生图**：input = 对应 mood 立绘；prompt = §3（+ §5 后缀）+ `isolate the creature on a flat uniform plain background, remove ALL environment / ground / mist / sky / water / rain, no shadow, no vignette, centered, generous margin`。
   > `background:"transparent"` 实测**不生效**（返回 RGB 带底图）——**不要依赖它，一律自行键色**。
2. 用 `scripts/matte_character.py` 对素底做**自适应键色**（相对背景饱和度 + 相对暗度），边缘羽化 0.7–0.8px。
   > 若主体有**高光水珠/强反光**，键色后可能留下灰斑——把 `THRESH` 调高或对中低 alpha 区域做连通域清理。
3. **断言（硬门禁）**：输出必须 RGBA，且 `alpha.min() ≤ 8`（存在真透明区）、**四角 alpha ≤ 8**。任一不满足即判失败，重做。
4. 归档为 `assets/char/timo-cut-{mood}.png`，覆盖旧的伪抠图。

## 7. 使用红线

- 贴纸**只用抠图**（透明底 + 柔和投影）；**禁用**带环境的 jpg 当贴纸。
- 新增任何姿态 / 情绪，**先改本契约**再生成。
- 换参考图 = 换角色，必须重生成**全部**立绘，不允许只改一张。

## 8. 工具链

- 生成：`ImageGen`（`background:"transparent"` + `image:[mood jpg]` 图生图）。
- 量化 / 断言：Pillow（同源脚本见 `docs/DESIGN-SOWII.md` 文末附录）。
