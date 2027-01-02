# Cloudforge Ridge -demo

**English** · [简体中文](README.zh-CN.md)

> **Test build. This world, its rules and its bundled plugin may change at any time.**

Ten mist-cleared days before winter gales seal Cloudforge Ridge. Your late master left a cooling earth-vein crucible, three disciples with competing burdens, a lean pouch of Spirit Stones, and a Tri-Peak Furnace Audit filed by Cindercliff Hall across the chasm. Will you break through to Golden Core and forge a Sovereign Blade, build a case of mountain law and Guild witnesses, or uncover what Cindercliff is hiding?

## Run the Mist-Opening season

1. **Seal one opening decree.** Choose **Kindle the Core Vein** (forge heat and extra ore at the cost of vitality and early rival attention), **Open the Cloud Gate** (Spirit Stones and a Nine-Dew Pill under higher pressure), or **Retreat into the Mist** (begin at Foundation Peak under quiet mist with a cold furnace and sparse purse).
2. **Work five connected mountain sites.** Moving between **Cloudforge Hearth**, **Cloudbreak Terrace**, **Cold-Vein Gorge**, **Mistfoot Market** and **Cindercliff Watch** and quick market trades take no days. Major sect actions—stoking, forging, refining Qi, breakthroughs, mending the Mist Ward, mining, foraging, patrolling, brokering a Guild Charter, parleying and dueling—each advance one day of the ten-day season (Days 1–10).
3. **Interlock forge, Dao, trade and disciples.** Mine Cloud Iron and gather Mist Lotuses in the gorge; stoke the Hearth and forge the **Mist-Quenched Sword**, **Cloud-Script Mirror** or masterwork **Cloudforge Sovereign Blade**; refine Qi and attempt **Golden Core** on Cloudbreak Terrace; buy Spirit Coal, Nine-Dew Pills, Frost-Scale Vests or Star-Sand at Mistfoot Market; and win the steadfast trust of **Shen Yan**, **Su Qinghe** and **Lin Qiu** to unlock heat savings, safer mining, stronger cultivation and trial support.
4. **Answer the Tri-Peak Crucible Audit.** Cindercliff pressure rises on Days 3, 6 and 9 unless countered, squeezing Star-Sand and Guild Charter fees at Pressure 5+ and forcing the Audit early at Pressure 8. On Days 8–10 you may convene the Audit early at the Hearth and withdraw without spending a day. At Pressure 8 or after Day 10 the Audit becomes mandatory. You still choose how to answer. Choose **Dao & Blade**, **Law & Covenants**, the discovered **Twin-Furnace Compact**, or a **Branch Hall** concession. All checks and resulting verdicts are deterministic and previewed before you commit.

**You can defend the ridge without a fight.** Secure a Guild Charter at Mistfoot Market, forge a Cloud-Script Mirror at the Hearth and argue your case under Law & Covenants. Or mend the ward, reach Golden Core and parley at the Watch. The Charter of the Three Peaks ending also requires the Boundary Deed seized on patrol.

## After the Audit

The pass opens for just ten days every nine years. Eight endings decide the fate of the ridge and its disciples for this season. Signing a Branch Hall covenant or banking the embers at zero Vitality can end the season early.

- Hearth actions close and unfinished seasonal goals settle. You can keep talking. The clock still advances one day every six exchanges. Rival pressure stops and no new season starts automatically.
- Undo back to the decision to change your choice. To keep both endings, choose **Fork as new save** before the decision or use `/fork <step>` in the CLI with a step before the verdict. You can also start a new game with a different decree.

All five sites and eight endings work offline with the bundled plugin. Free conversation uses the host narrator and the current sect facts.

## Installation

Install the world in **Settings → Install packs** and review the bundled plugin in **Permissions**. From a Covel checkout, inspect and approve the plugin with:

```sh
node cli/pack.ts install covel-ai/covel-worlds#worlds/cloudforge
node cli/pack.ts list
node cli/pack.ts trust cloudforge.hearth
```

Downloading the world grants no permission to run code; review `cloudforge.hearth` and its contracts (`activity@1`, `items@1`, `time@1`, `scene@1`, `relations@1`, `changes@1`) before trusting it. After consent, run:

```sh
node cli/play.ts --demo --new --world cloudforge --language en
```

Or open **Cloudforge Ridge -demo** in the web client. Use Read mode for the action buttons; open the side panel to check the **Sect Ledger**, **Tri-Peak Audit Readiness**, **Inventory** (gear and Mistfoot Market shop), **Relations** and **Plot**.

## Credits and license

The cover illustration was generated for Cloudforge Ridge with OpenAI image generation. The original story, artwork, data and code are distributed under the [MIT License](LICENSE).
