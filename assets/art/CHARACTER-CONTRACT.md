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

## 2. 视觉规格（钉死，禁止自由发挥）

| 维度 | 规格 |
|---|---|
| 形态 | **单一圆球形身体，无外露四肢**（球体即全身），略扁的正圆 |
| 材质 | 密集苔藓绒毛，纤维 2–4px 表观；湿润带露珠反光；非塑料、非平滑毛毡 |
| 主体色 | 苔绿（实测 `timo-mood-great` 圆蒙版）：暗部 `#2B2D20`、中间调 `#3F402E`、受光暖卡其绿 `#8B7B50` |
| 眼睛 | 两只，大而圆，近黑 `#02070B`（微冷）；一颗大方形白高光（左上一颗为主）；长在绒毛里，**无眼白框、无眉毛** |
| 头顶嫩芽 | 一支两叶，实测浅鼠尾草绿 `#B0BA95` → `#BBC5AA`；叶脉清晰、略外张；无花无果 |
| 光 | 柔和散射顶光 + 逆光边缘光；浅景深；**禁硬阴影、禁 vignette** |
| 情绪语言 | **只靠眼睛形状（+ 可无的嘴）** 表达，不用眉、不用手势 |

> ⚠️ 修正：`docs/DESIGN-SOWII.md` §2 旧描述写"短手短脚"，与现有 4 张立绘（均是**无四肢**的纯球体）矛盾。
> **以现有立绘为准（无四肢）**。若要给苔米加手脚，须先改本契约并重生成**全部**立绘。

## 3. 锁定正向 Prompt（复制即用，勿改）

```
Timo — a single round ball creature made entirely of dense fuzzy moss, olive-green fibrous tufts,
two big glossy near-black eyes with one large square white catchlight, a small two-leaf sprout
growing from the crown, moist dewdrop speckles, plush realistic 3D render, macro photography look,
soft diffused top light with subtle back rim light, shallow depth of field, cute gentle expression,
centered, full body, generous margin
```

## 4. 锁定负面词（勿删）

```
human face, human skin, human hands, fingers, arms, legs, feet, clothes, hat, accessories,
text, letters, speech bubble, caption, watermark, signature, logo, frame,
flat 2D illustration, cel-shaded anime, cartoon outline, plastic smooth surface, low-poly,
hard edges, harsh shadow, drop shadow, vignette, ground contact,
second creature, multiple creatures, extra eyes, extra teeth, fangs, claws,
horror, scary, menacing, makeup
```

## 5. 情绪变体后缀（叠加在 §3 之后）

| mood | 后缀 | 对应立绘 |
|---|---|---|
| `flat` | `half-lidded sleepy eyes, calm neutral expression, no mouth` | timo-mood-flat |
| `good` | `soft gentle smile, relaxed eyes` | timo-mood-good |
| `great` | `wide happy open smile with small round teeth, big sparkling eyes` | timo-mood-great |
| `low` | `large glossy teary sad eyes, drooping leaves` | timo-mood-low |

## 6. 真透明抠图流程（禁止白底假抠）

1. **图生图**：input = 对应 mood 立绘；prompt = §3（+ §5 后缀）+ `isolate the creature on a plain flat background, remove all environment / ground / mist / sky / water, no shadow, no vignette, centered, generous margin`；参数 `background = transparent`。
2. 若输出仍带底 / 带暗角 → 用 PIL 对纯色底做键色抠图（阈值 ΔE），边缘 1–2px 羽化。
3. **断言（硬门禁）**：输出必须 RGBA，且 `alpha.min() ≤ 8`（存在真透明区）、**四角 alpha ≤ 8**。任一不满足即判失败，重做。
4. 归档为 `assets/char/timo-cut-{mood}.png`，覆盖旧的伪抠图。

## 7. 使用红线

- 贴纸**只用抠图**（透明底 + 柔和投影）；**禁用**带环境的 jpg 当贴纸。
- 新增任何姿态 / 情绪，**先改本契约**再生成。
- 换参考图 = 换角色，必须重生成**全部**立绘，不允许只改一张。

## 8. 工具链

- 生成：`ImageGen`（`background:"transparent"` + `image:[mood jpg]` 图生图）。
- 量化 / 断言：Pillow（同源脚本见 `docs/DESIGN-SOWII.md` 文末附录）。
