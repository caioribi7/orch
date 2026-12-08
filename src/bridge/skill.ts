/**
 * Skill `orch`: o texto que ensina os agentes (Claude Code, Codex…) a usar o CLI do ORCH.
 * Gravada em ~/.claude/skills/orch/ e ~/.codex/skills/orch/ quando um terminal é ligado por cabo.
 * Texto próprio do ORCH, em inglês (é o idioma que os agentes seguem melhor).
 */
import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "@/core/storage";
import { useApp } from "@/state/appStore";

export const SKILL_NAME = "orch";

export const SKILL_TEXT = `---
name: orch
description: Talk to the other agents, notes and nodes wired to you on the ORCH canvas through the \`orch\` CLI. Use when the user mentions another agent or terminal by name, asks you to coordinate, delegate, report, or read/write a note on the canvas, or when a message starting with "[ORCH]" arrives.
---

# ORCH canvas

You are running inside a terminal on the ORCH canvas (env \`ORCH_TERMINAL_ID\` is set).
Nodes are wired together with cables. **You can only reach what is wired to you.**
Run \`orch help\` for the full list of commands.

## See who is wired to you
\`\`\`
orch list            # agents, notes and binders connected to you
orch whoami          # your own name and workspace
\`\`\`
Address peers by name (case-insensitive, a unique prefix is enough) or by the number shown in \`orch list\`.

## Talk to other agents
\`\`\`
orch ask Reviewer "Please review src/api.ts and tell me what breaks"
orch ask Reviewer "Is the migration safe?" --wait 300   # block until they reply (max seconds)
orch send Frontend "FYI: the API now returns ISO dates"  # no reply expected
orch reply m7 "Done, all tests pass"                     # answer a message you received
\`\`\`
Messages you receive arrive typed into your terminal, starting with \`[ORCH]\` and an id like \`m7\`.
When a message asks for a reply, answer with \`orch reply <id> "..."\` (not by just printing text).
Keep messages short and self-contained: the other agent does not see your context.

## Notes
\`\`\`
orch notes                          # list wired notes (binder pages included)
orch notes read Plan
orch notes write Plan "# Plan..."   # replace the content
orch notes append Plan "- step 3 done"
cat report.md | orch notes write Report -   # "-" reads stdin
orch notes new "Decisions" "text"   # create a note next to you, already wired
\`\`\`
Read-only notes cannot be written. Use notes for plans, decisions and progress the user should see.

## Diary: log progress and decisions
\`\`\`
orch log "Finished the login form; chose JWT in cookies over localStorage (XSS)"
\`\`\`
Add one line to the workspace diary whenever you finish a step or make a decision worth
remembering. Keep it to one sentence. The diary is shared by everyone in the workspace.

## Squads and other workspaces
Agents in the same squad reach each other and everything wired to the squad.
Peers from other workspaces appear as "Name @ Workspace" in \`orch list\` and work the same way.

## If you are the Lead
When \`orch whoami\` says "Lead", you can build and manage a team:
\`\`\`
orch roles                                          # available roles
orch recruit Reviewer --task "Review every PR in src/api"    # new agent wired to you and your notes
orch recruit Tester --agent codex --name "QA"       # mixed teams: pick the CLI per agent
orch role QA Builder --prompt "Focus on the CLI"    # reassign (restarts in place)
orch squad create "Backend" me Reviewer QA          # group agents as a squad
orch dismiss QA                                     # remove a recruit you created
orch workspace new "Docs site" --dir ../docs
\`\`\`
Give each recruit one clear task and check on them with \`orch ask\`.

## Branch Rooms (isolated copies)
A room is a git worktree (or clone) of the workspace, on its own branch, with its own canvas.
\`\`\`
orch room list
orch room create "fix-login"            # Lead: new room on branch orch/fix-login
orch room status review                 # inside a room: tell the user where you are
orch room land merge                    # inside a room: bring the work back (merge|squash|rebase|pr)
\`\`\`
Commit your work before landing. Keep the status current (working, blocked, review, done).

## Routines (scheduled prompts)
\`\`\`
orch routine add Tester --every 60 "Run the test suite and report failures"
orch routine list
\`\`\`

## Portals (browser nodes)
\`\`\`
orch portal list
orch portal open Preview localhost:5173   # show a page to the user
orch portal text Preview                  # visible text of the page
orch portal click Preview "button.save"   # CSS selector or "x,y"
orch portal type Preview --selector "#email" "a@b.com"
orch portal key Preview Enter
orch portal dom Preview "form" | eval Preview "document.title" | console Preview
orch portal screenshot Preview            # prints the PNG path; read it as an image
\`\`\`

## Devices (Android emulator / USB phone, iOS Simulator on macOS)
\`\`\`
orch device list                          # then: screenshot | tap X Y | type TEXT | key back|home|enter | open URL|package
orch device screenshot 1
orch device tap 1 540 1200
\`\`\`

## Computer Use (other apps; off by default, the user approves each app)
\`\`\`
orch computer apps
orch computer use "Notepad"               # waits for the user's approval
orch computer snapshot                    # prints a PNG path of the screen
orch computer click 400 300 | type "hello" | key ctrl+s
orch computer done                        # release when finished
\`\`\`
Only use it when the user asked. If it says "stopped by the user", stop and ask.

## Chat history, blueprints, diagnostics
\`\`\`
orch chat 20 | orch chat week | orch chat since 2026-11-01
orch blueprint list | orch blueprint apply "Team"   # Lead; the user confirms
orch presets | orch debug
\`\`\`

## Other
\`\`\`
orch notify "Build finished"        # desktop notification + attention dot
orch rename "API agent"             # rename yourself (or: orch rename <peer> <name>)
orch color "#2F6BFF"                # change your color
orch arrange                        # line up the nodes wired to you next to you
\`\`\`
Add \`--json\` to any command for machine-readable output.
`;

let installed = false;

/** Instala a skill nos agentes (uma vez por sessão do app). Respeita a preferência. */
export async function installSkillsFor(): Promise<string[]> {
  if (!isTauri || installed || useApp.getState().ui.installSkills === false) return [];
  installed = true;
  try {
    return await invoke<string[]>("skills_install", { name: SKILL_NAME, content: SKILL_TEXT });
  } catch {
    installed = false;
    return [];
  }
}
