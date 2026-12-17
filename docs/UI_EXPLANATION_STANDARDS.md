# PanelForge UI Explanation & Discoverability Standard

**Status:** Approved project-wide requirement, effective 2026-12-17.  
**Applies to:** Every existing and future PanelForge workspace, tab, panel, section, control and workflow.

## Purpose
Users should be able to understand what a feature or control is for without guessing, searching the code, or relying on undocumented knowledge. Clear, appropriately placed explanations are part of the feature, not optional polish.

## Choose the right explanation pattern
| UI location / content | Preferred explanation |
|---|---|
| Tab or major workspace | Concise description near the title explaining its purpose and main outcome |
| Section or grouped controls | Short description explaining what the group controls |
| Unfamiliar setting, field or selector | Inline helper text when consequences matter; otherwise a concise tooltip |
| Icon-only button or unfamiliar action | Tooltip naming the action and its effect |
| Complex or multi-step workflow | Contextual Help or short guided instructions, with links to fuller Help where useful |
| Warning, compatibility or licence status | Explain the condition, practical consequence and available next step |
| Progress, empty or unavailable state | Explain what is happening, why when known, and what the user can do |

## Writing rules
- Use plain, direct language and explain specialist terms when they first matter.
- State what the item is, what it does, and why or when a user would use it; keep tooltips short and put detail in Help.
- Describe actual implemented behaviour only. Never promise unsupported formats, engines, actions, compatibility or automatic behaviour.
- Explain consequential defaults, resource use, model switching, file effects, destructive actions and external/local processing where relevant.
- Use consistent names across UI, Help, feature catalogue and documentation.
- Avoid repeating the same paragraph in every control. Put shared explanations at tab/section level and add tooltips only where they answer a distinct question.
- Do not add clutter to obvious controls or purely decorative elements.
- Do not use hover-only text for essential instructions, warnings, licence conditions or accessibility-critical information. Important content must also be available inline, by keyboard/focus, or in Help. Tooltips should work with mouse and keyboard where supported.
- Tooltips should identify the control and its effect, not merely repeat its label.

## Audit and delivery requirements
- Audit existing workspaces as well as new features. Record omissions and address them incrementally in sensible feature work packages; do not claim the entire application has been audited without evidence.
- Review every new tab, section, setting, button, selector, status and workflow for an appropriate explanation before delivery.
- When modifying an existing feature, improve descriptions for the controls and sections touched, and record adjacent high-impact omissions found.
- Update relevant in-app Help, feature descriptions/catalogue and user documentation whenever behaviour or discoverability changes.
- Include explanation coverage in feature acceptance criteria and final UI review.
- Keep a discoverability audit list in handover/issue history until the existing UI review is completed. Mark items complete only after source review and, where necessary, runtime verification.

## Example
The supplied Local GGUF Model Selector tooltip is the target style: it explains that the selector discovers GGUF files in the models folder and stops Jinky before switching models so llama-server can load the next model cleanly into VRAM. It explains both purpose and operational consequence rather than merely repeating the control name.

## Minimum review checklist
- [ ] Is the purpose of each tab/workspace clear?
- [ ] Are sections described where their purpose is not obvious?
- [ ] Do unfamiliar controls explain their effect and important options?
- [ ] Do icon-only actions have meaningful tooltips?
- [ ] Are warnings, licence states, compatibility and resource consequences explained outside hover-only UI?
- [ ] Can users access essential explanations by keyboard/focus and in Help where appropriate?
- [ ] Are descriptions accurate against implemented behaviour?
- [ ] Are Help, feature catalogue and relevant documentation kept in sync?
