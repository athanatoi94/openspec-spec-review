#!/usr/bin/env node

import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import process from "node:process";
import { promisify } from "node:util";

import { buildCodeReviewPrompt, buildPrompt, extractJsonPayload, normalizeReview, runCodex, runOpenAICompatible } from "../lib/review-core.mjs";

const FLOW_ALIASES = {
  requirement: "需求准入",
  requirements: "需求准入",
  prd: "需求准入",
  technical: "技术方案准入",
  tech: "技术方案准入",
  design: "技术方案准入",
  testcase: "测试用例准入",
  testcases: "测试用例准入",
  test: "测试用例准入",
};

const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const execFileAsync = promisify(execFile);

function usage() {
  return `Usage:
  opsx-review init [--root <dir>] [--tools cursor,codex,claude,deepseek]
  opsx-review install-global [--tools cursor,codex,claude,deepseek]
  opsx-review spec_review --change <change-id> [--flow requirement|technical|testcase]
  opsx-review code_review --change <change-id> [--base <ref>] [--head <ref>]
  opsx-review approve_plan --change <change-id> --by <reviewer> [--note <text>] [--confirm]
  opsx-review ci --change <change-id> [--profile customerprod] [--strict]
  opsx-review --change <change-id> [--flow requirement|technical|testcase]
  opsx-review --file <path> [--flow requirement|technical|testcase]

Options:
  init                 Install selected command templates, skills, and npm script into target root.
  install-global       Install user-level command templates when supported by the tool.
  spec_review          Review OpenSpec documents before implementation.
  code_review          Review code changes against an OpenSpec change.
  approve_plan         Record explicit human approval for proposal/design before apply.
  ci                   Run deterministic CI checks and write evidence for the change.
  --tools <list>       Tools for install-global. Defaults to cursor,codex,claude,deepseek.
  --change <id>        Review openspec/changes/<id> as one spec bundle.
  --file <path>        Review a single markdown/text file. Can be repeated.
  --root <dir>         Target project root. Defaults to current working directory.
  --flow <flow>        requirement, technical, testcase, or Chinese flow name.
  --skills <dir>       Append markdown files in a skills directory.
  --lang <zh|en>       Output language. Defaults to zh.
  --project-path <dir> Add target project context for technical review.
  --diff <path>        Read a pre-generated diff file for code_review.
  --base <ref>         Git base ref for code_review. Defaults to HEAD when omitted.
  --head <ref>         Git head ref for code_review. Used with --base.
  --staged             Review staged changes with git diff --cached.
  --out <path>         Write structured JSON result. Defaults beside the reviewed change.
  --report <path>      Write markdown report. Defaults beside JSON output.
  --runner <runner>    codex, deepseek, local-deepseek, or openai-compatible. Defaults to codex.
  --api-base <url>     Chat completions API base for openai-compatible runners.
  --api-key <key>      API key. Defaults to DEEPSEEK_API_KEY or OPENAI_API_KEY.
  --model <name>       Model for openai-compatible runners.
  --strict             Exit 1 unless decision_status is pass.
`;
}

function parseArgs(argv) {
  const options = { files: [] };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "init") options.command = "init";
    else if (["install-global", "global-init", "init-global"].includes(arg)) options.command = "install_global";
    else if (["spec_review", "spec-review", "review"].includes(arg)) options.command = "spec_review";
    else if (["code_review", "code-review"].includes(arg)) options.command = "code_review";
    else if (["approve_plan", "approve-plan"].includes(arg)) options.command = "approve_plan";
    else if (arg === "ci") options.command = "ci";
    else if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--strict") options.strict = true;
    else if (arg === "--staged") options.staged = true;
    else if (arg === "--change") options.change = argv[++index];
    else if (arg === "--file") options.files.push(argv[++index]);
    else if (arg === "--root") options.root = argv[++index];
    else if (arg === "--flow") options.flow = argv[++index];
    else if (arg === "--skills") options.skillsDir = argv[++index];
    else if (arg === "--lang" || arg === "--locale") options.lang = argv[++index];
    else if (arg === "--project-path") options.projectPath = argv[++index];
    else if (arg === "--diff") options.diff = argv[++index];
    else if (arg === "--base") options.base = argv[++index];
    else if (arg === "--head") options.head = argv[++index];
    else if (arg === "--out") options.out = argv[++index];
    else if (arg === "--report") options.report = argv[++index];
    else if (arg === "--tools") options.tools = argv[++index];
    else if (arg === "--runner") options.runner = argv[++index];
    else if (arg === "--api-base") options.apiBase = argv[++index];
    else if (arg === "--api-key") options.apiKey = argv[++index];
    else if (arg === "--model") options.model = argv[++index];
    else if (arg === "--by") options.reviewer = argv[++index];
    else if (arg === "--note") options.note = argv[++index];
    else if (arg === "--profile") options.profile = argv[++index];
    else if (arg === "--confirm") options.confirm = true;
    else throw new Error(`未知参数：${arg}`);
  }

  return options;
}

function normalizeLang(lang) {
  if (["en", "en-us", "english"].includes(String(lang || "").toLowerCase())) return "en";
  return "zh";
}

function resolveFlow(flow) {
  if (!flow) return "需求准入";
  return FLOW_ALIASES[flow] || flow;
}

async function pathExists(filePath) {
  try {
    await readFile(filePath);
    return true;
  } catch {
    return false;
  }
}

async function listMarkdownFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listMarkdownFiles(entryPath)));
    } else if (/\.(md|markdown|txt)$/i.test(entry.name)) {
      files.push(entryPath);
    }
  }

  return files.sort();
}

async function readFileBlock(filePath) {
  const content = await readFile(filePath, "utf8");
  return `# File: ${filePath}\n\n${content.trim()}`;
}

function resolveFromRoot(inputPath, rootDir) {
  return path.isAbsolute(inputPath) ? inputPath : path.join(rootDir, inputPath);
}

async function readChangeBundle(changeId, rootDir) {
  const changeDir = path.join(rootDir, "openspec", "changes", changeId);
  const preferredFiles = ["proposal.md", "design.md", "tasks.md"].map((name) => path.join(changeDir, name));
  const specDir = path.join(changeDir, "specs");
  const files = [];

  for (const file of preferredFiles) {
    if (await pathExists(file)) files.push(file);
  }

  try {
    files.push(...(await listMarkdownFiles(specDir)));
  } catch {
    // spec deltas are optional in lightweight OpenSpec changes.
  }

  if (files.length === 0) {
    throw new Error(`未找到 OpenSpec 变更文档：${changeDir}`);
  }

  return {
    changeDir,
    requirement: (await Promise.all(files.map(readFileBlock))).join("\n\n---\n\n"),
  };
}

async function readSkills(skillsDir, rootDir, lang = "zh") {
  const resolvedSkillsDir = skillsDir
    ? resolveFromRoot(skillsDir, rootDir)
    : path.join(PACKAGE_DIR, lang === "en" ? "review-skills-en" : "review-skills");
  const files = await listMarkdownFiles(resolvedSkillsDir);
  const blocks = await Promise.all(files.map(readFileBlock));
  return blocks.join("\n\n---\n\n");
}

async function runGitDiff(args, rootDir) {
  const { stdout } = await execFileAsync("git", ["diff", ...args], {
    cwd: rootDir,
    maxBuffer: 20 * 1024 * 1024,
  });
  return stdout.trim();
}

async function readCodeDiff(options, rootDir) {
  if (options.diff) {
    const diffPath = resolveFromRoot(options.diff, rootDir);
    return {
      label: path.relative(rootDir, diffPath),
      content: (await readFile(diffPath, "utf8")).trim(),
    };
  }

  if (options.staged) {
    return {
      label: "git diff --cached",
      content: await runGitDiff(["--cached"], rootDir),
    };
  }

  if (options.base) {
    const range = options.head ? `${options.base}...${options.head}` : `${options.base}...HEAD`;
    return {
      label: `git diff ${range}`,
      content: await runGitDiff([range], rootDir),
    };
  }

  return {
    label: "git diff HEAD",
    content: await runGitDiff(["HEAD"], rootDir),
  };
}

async function copyDirectory(sourceDir, targetDir) {
  const entries = await readdir(sourceDir, { withFileTypes: true });
  await mkdir(targetDir, { recursive: true });

  for (const entry of entries) {
    const sourcePath = path.join(sourceDir, entry.name);
    const targetPath = path.join(targetDir, entry.name);
    if (entry.isDirectory()) {
      await copyDirectory(sourcePath, targetPath);
    } else {
      await copyFile(sourcePath, targetPath);
    }
  }
}

function homeDir() {
  return process.env.HOME || process.env.USERPROFILE;
}

function parseTools(tools) {
  return new Set(
    String(tools || "cursor,codex,claude,deepseek")
      .split(",")
      .map((tool) => tool.trim().toLowerCase())
      .filter(Boolean),
  );
}

async function copyCommandSet(sourceTool, targetDir) {
  await mkdir(targetDir, { recursive: true });
  await copyDirectory(path.join(PACKAGE_DIR, "commands", sourceTool), targetDir);
}

function toGlobalTemplate(content) {
  return content
    .replaceAll("npm run openspec:spec-review -- --change <change-id> --flow <flow> --skills review-skills --strict", "opsx-review spec_review --change <change-id> --flow <flow> --strict")
    .replaceAll("npm run openspec:code-review -- --change <change-id> --base main --skills review-skills --strict", "opsx-review code_review --change <change-id> --base main --strict")
    .replaceAll("npm run openspec:code-review -- --change <change-id> --staged --skills review-skills --strict", "opsx-review code_review --change <change-id> --staged --strict")
    .replaceAll("npm run openspec:code-review -- --change <change-id> --diff <path> --skills review-skills --strict", "opsx-review code_review --change <change-id> --diff <path> --strict")
    .replaceAll("For English output, add `--lang en --skills review-skills-en`.", "For English output, add `--lang en`. The CLI uses packaged English review skills by default.");
}

async function copyGlobalCommandSet(sourceTool, targetDir) {
  const sourceDir = path.join(PACKAGE_DIR, "commands", sourceTool);
  const files = await listMarkdownFiles(sourceDir);
  await mkdir(targetDir, { recursive: true });

  for (const file of files) {
    const targetPath = path.join(targetDir, path.relative(sourceDir, file));
    await mkdir(path.dirname(targetPath), { recursive: true });
    await writeFile(targetPath, toGlobalTemplate(await readFile(file, "utf8")), "utf8");
  }
}

async function writePackageScript(rootDir) {
  const packagePath = path.join(rootDir, "package.json");
  let pkg = { private: true };

  try {
    pkg = JSON.parse(await readFile(packagePath, "utf8"));
  } catch {
    // Create a minimal package.json when the target project does not have one.
  }

  pkg.scripts ||= {};
  pkg.scripts["openspec:review"] ||= "opsx-review";
  pkg.scripts["openspec:spec-review"] ||= "opsx-review spec_review";
  pkg.scripts["openspec:code-review"] ||= "opsx-review code_review";
  pkg.scripts["openspec:approve-plan"] ||= "opsx-review approve_plan";
  pkg.scripts["openspec:ci"] ||= "opsx-review ci";
  await writeFile(packagePath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
}

async function initProject(rootDir, selectedTools) {
  await mkdir(path.join(rootDir, "review-skills"), { recursive: true });
  await mkdir(path.join(rootDir, "openspec"), { recursive: true });

  await copyDirectory(path.join(PACKAGE_DIR, "review-skills"), path.join(rootDir, "review-skills"));
  await copyDirectory(path.join(PACKAGE_DIR, "review-skills-en"), path.join(rootDir, "review-skills-en"));
  const commandTargets = {
    codex: [".codex", "prompts"],
    claude: [".claude", "commands"],
    cursor: [".cursor", "commands"],
  };
  for (const tool of ["codex", "claude", "cursor"]) {
    if (!selectedTools.has(tool)) continue;
    const targetDir = path.join(rootDir, ...commandTargets[tool]);
    await mkdir(targetDir, { recursive: true });
    await copyCommandSet(tool, targetDir);
  }
  if (selectedTools.has("codex")) {
    await copyDirectory(path.join(PACKAGE_DIR, "skills", "opsx-minimal-change"), path.join(rootDir, ".codex", "skills", "opsx-minimal-change"));
  }
  await writeFile(
    path.join(rootDir, "openspec", "OPSX_REVIEW.md"),
    `# OPSX Review\n\nThis project is configured to use Codex slash commands as the developer-facing OpenSpec workflow. The npm package is an implementation detail invoked by those prompts.\n\n## Flow\n\n\`/prompts:opsx-propose <change-id>\`\n\n\`/prompts:opsx-apply <change-id>\`\n\n\`/prompts:opsx-spec-review <change-id> technical\` (optional)\n\n\`/prompts:opsx-ci <change-id>\`\n\n\`/prompts:opsx-code-review <change-id>\`\n\nHuman review and merge remain mandatory.\n`,
    "utf8",
  );
  await writePackageScript(rootDir);

  console.log(`Installed opsx-review into ${rootDir}`);
  console.log("Try: npm run openspec:spec-review -- --help");
}

async function recordPlanApproval(options, rootDir) {
  if (!options.change) throw new Error("approve_plan 需要提供 --change。");
  if (!options.reviewer) throw new Error("approve_plan 需要提供 --by <reviewer>。");
  if (!options.confirm) throw new Error("approve_plan 需要显式提供 --confirm，表示人工已审核 proposal/design。");
  const changeDir = path.join(rootDir, "openspec", "changes", options.change);
  const proposal = path.join(changeDir, "proposal.md");
  const design = path.join(changeDir, "design.md");
  if (!(await pathExists(proposal)) || !(await pathExists(design))) {
    throw new Error(`未找到完整技术方案：${changeDir}（需要 proposal.md 和 design.md）。`);
  }
  const approval = {
    change: options.change,
    reviewer: options.reviewer,
    note: options.note || "",
    approvedAt: new Date().toISOString(),
    basis: ["proposal.md", "design.md"],
  };
  await mkdir(changeDir, { recursive: true });
  await writeFile(path.join(changeDir, "plan-approval.json"), `${JSON.stringify(approval, null, 2)}\n`, "utf8");
  console.log(`Plan approved by ${options.reviewer}`);
  console.log(`Evidence: ${path.join(changeDir, "plan-approval.json")}`);
}

async function runCommand(command, args, rootDir, label) {
  console.log(`[CI] ${label}: ${command} ${args.join(" ")}`);
  const result = await execFileAsync(command, args, { cwd: rootDir, maxBuffer: 40 * 1024 * 1024 });
  return { label, command, args, stdout: result.stdout || "", stderr: result.stderr || "", status: "pass" };
}

async function runCi(options, rootDir) {
  if (!options.change) throw new Error("ci 需要提供 --change。");
  const changeDir = path.join(rootDir, "openspec", "changes", options.change);
  const profile = options.profile || "customerprod";
  const checks = [];
  try {
    if (profile === "customerprod") {
      checks.push(await runCommand("mvn", ["-pl", "test", "-am", "test", "-DskipTests=false", "-DisSkipUnitTest=false", "-DisSkipIntegrationTest=false"], rootDir, "maven-test"));
    } else {
      checks.push(await runCommand("npm", ["test"], rootDir, "npm-test"));
    }
  } catch (error) {
    checks.push({ label: "build-or-test", status: "fail", error: error.message, stdout: error.stdout || "", stderr: error.stderr || "" });
  }
  const report = { change: options.change, profile, generatedAt: new Date().toISOString(), checks, decision_status: checks.every((item) => item.status === "pass") ? "pass" : "hold", note: "Deterministic CI evidence; run code_review for AI first review." };
  await mkdir(changeDir, { recursive: true });
  await writeFile(path.join(changeDir, "ci-report.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(`CI decision: ${report.decision_status}`);
  console.log(`Evidence: ${path.join(changeDir, "ci-report.json")}`);
  if (options.strict && report.decision_status !== "pass") process.exitCode = 1;
}

async function installGlobal(options) {
  const home = homeDir();
  if (!home) throw new Error("Cannot resolve home directory for global install.");

  const tools = parseTools(options.tools);
  const installed = [];

  if (tools.has("cursor")) {
    await copyGlobalCommandSet("cursor", path.join(home, ".cursor", "commands"));
    installed.push("~/.cursor/commands");
  }

  if (tools.has("codex")) {
    await copyGlobalCommandSet("codex", path.join(home, ".codex", "prompts"));
    installed.push("~/.codex/prompts");
  }

  if (tools.has("claude")) {
    await copyGlobalCommandSet("claude", path.join(home, ".claude", "commands"));
    installed.push("~/.claude/commands");
  }

  if (tools.has("deepseek")) {
    await copyCommandSet("deepseek", path.join(home, ".opsx-review", "commands", "deepseek"));
    installed.push("~/.opsx-review/commands/deepseek");
  }

  console.log("Installed OPSX global command templates:");
  for (const target of installed) console.log(`- ${target}`);
  console.log("CLI is available globally after: npm install -g @athanatoi94/opsx-review");
}

function resolveRunnerConfig(options) {
  const runner = String(options.runner || process.env.OPSX_REVIEW_RUNNER || "codex").toLowerCase();

  if (runner === "codex") {
    return { runner };
  }

  if (runner === "deepseek") {
    return {
      runner,
      apiBase: options.apiBase || process.env.DEEPSEEK_API_BASE || "https://api.deepseek.com/v1",
      apiKey: options.apiKey || process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY || "",
      model: options.model || process.env.DEEPSEEK_MODEL || "deepseek-chat",
    };
  }

  if (["local-deepseek", "openai-compatible", "openai"].includes(runner)) {
    return {
      runner,
      apiBase: options.apiBase || process.env.OPSX_API_BASE || process.env.OPENAI_BASE_URL || process.env.OPENAI_API_BASE || "",
      apiKey: options.apiKey || process.env.OPSX_API_KEY || process.env.OPENAI_API_KEY || "",
      model: options.model || process.env.OPSX_MODEL || process.env.OPENAI_MODEL || "",
    };
  }

  throw new Error(`未知 runner：${runner}`);
}

async function runReviewPrompt(prompt, options) {
  const runnerConfig = resolveRunnerConfig(options);
  if (runnerConfig.runner === "codex") return runCodex(prompt);
  return runOpenAICompatible(prompt, runnerConfig);
}

function toMarkdownReport({ review, sourceLabel, title = "Spec Review Report", lang = "zh" }) {
  const dimensions = review.dimensionScores
    .map((item) => `| ${item.label} | ${item.score} |`)
    .join("\n");
  const gates = review.qualityGates
    .map((item) => `| ${item.label} | ${item.status} | ${item.reason} | ${item.evidence} |`)
    .join("\n");
  const issues = review.issueQuestions
    .map(
      (item, index) => `### ${index + 1}. [${item.severity}/${item.category}] ${item.question}

- Owner: ${item.owner}
- Why: ${item.whyItMatters}
- Evidence: ${item.evidence}
- Close Condition: ${item.closeCondition}`,
    )
    .join("\n\n");

  const emptyText = lang === "en" ? "None" : "无";
  const labels = lang === "en"
    ? { source: "Source", decision: "Decision", decisionStatus: "Decision Status", totalScore: "Total Score", summary: "Summary" }
    : { source: "来源", decision: "决策", decisionStatus: "决策状态", totalScore: "总分", summary: "总结" };
  const list = (items) => (items.length ? items.map((item) => `- ${item}`).join("\n") : `- ${emptyText}`);

  return `# ${title}

- ${labels.source}: ${sourceLabel}
- ${labels.decision}: ${review.decision}
- ${labels.decisionStatus}: ${review.decisionStatus}
- ${labels.totalScore}: ${review.totalScore}
- ${labels.summary}: ${review.summary}

## Dimension Scores

| Dimension | Score |
| --- | ---: |
${dimensions}

## Quality Gates

| Gate | Status | Reason | Evidence |
| --- | --- | --- | --- |
${gates || `| ${emptyText} | - | - | - |`}

## Risks

${list(review.risks)}

## Questions

${issues || list(review.productQuestions)}

## Engineering Focus

${list(review.engineeringFocus)}

## Test Focus

${list(review.testFocus)}
`;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const rootDir = path.resolve(options.root || process.cwd());
  const command = options.command || "spec_review";
  const lang = normalizeLang(options.lang);

  if (options.help) {
    console.log(usage());
    return;
  }

  if (command === "init") {
    await initProject(rootDir, parseTools(options.tools));
    return;
  }

  if (command === "install_global") {
    await installGlobal(options);
    return;
  }

  if (command === "approve_plan") {
    await recordPlanApproval(options, rootDir);
    return;
  }

  if (command === "ci") {
    await runCi(options, rootDir);
    return;
  }

  if (command === "code_review" && options.change && options.strict) {
    const changeDir = path.join(rootDir, "openspec", "changes", options.change);
    const ciPath = path.join(changeDir, "ci-report.json");
    if (!(await pathExists(ciPath))) throw new Error("AI code review blocked：未找到 ci-report.json，请先执行 opsx-review ci。");
    const ciReport = JSON.parse(await readFile(ciPath, "utf8"));
    if (ciReport.decision_status !== "pass") throw new Error("AI code review blocked：ci-report.json 未通过 CI gate。");
  }

  if (command === "code_review" && !options.change) {
    throw new Error(`code_review 需要提供 --change，用于对照 OpenSpec 变更。\n${usage()}`);
  }

  if (command === "spec_review" && !options.change && options.files.length === 0) {
    throw new Error(`请提供 --change 或 --file。\n${usage()}`);
  }

  const flow = command === "code_review" ? "代码变更对齐评审" : resolveFlow(options.flow);
  const source = options.change
    ? await readChangeBundle(options.change, rootDir)
    : {
        changeDir: null,
        requirement: (await Promise.all(options.files.map((file) => readFileBlock(resolveFromRoot(file, rootDir))))).join("\n\n---\n\n"),
      };
  const customSkills = await readSkills(options.skillsDir, rootDir, lang);
  const codeDiff = command === "code_review" ? await readCodeDiff(options, rootDir) : null;

  if (codeDiff && !codeDiff.content) {
    throw new Error(`未找到可评审的代码变更：${codeDiff.label}`);
  }

  const prompt = command === "code_review"
    ? buildCodeReviewPrompt({
        specBundle: source.requirement,
        codeDiff: codeDiff.content,
        customSkills,
        diffLabel: codeDiff.label,
        lang,
      })
    : buildPrompt({
        requirement: source.requirement,
        flow,
        customSkills,
        projectPath: options.projectPath ? resolveFromRoot(options.projectPath, rootDir) : "",
        lang,
      });

  const result = await runReviewPrompt(prompt, options);
  const structuredOutput = result.fileOutput || result.stdout;

  if (!structuredOutput) {
    throw new Error(result.stderr || `codex 执行失败，退出码 ${result.code}。`);
  }

  const { payload, repaired } = extractJsonPayload(structuredOutput);
  const review = normalizeReview(payload, flow, lang);
  const defaultOut = options.change
    ? path.join(source.changeDir, command === "code_review" ? "code-review.json" : "spec-review.json")
    : path.join(rootDir, ".runtime-logs", "openspec-spec-review.json");
  const outputPath = path.resolve(options.out || defaultOut);
  const reportPath = path.resolve(options.report || outputPath.replace(/\.json$/i, ".md"));
  const output = {
    source: options.change ? path.relative(rootDir, source.changeDir) : options.files,
    command,
    diff: codeDiff?.label,
    rootDir,
    flow,
    lang,
    repaired,
    review,
    rawOutput: structuredOutput,
    generatedAt: new Date().toISOString(),
  };

  await mkdir(path.dirname(outputPath), { recursive: true });
  await mkdir(path.dirname(reportPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(output, null, 2)}\n`, "utf8");
  await writeFile(
    reportPath,
    toMarkdownReport({
      review,
      sourceLabel: codeDiff ? `${String(output.source)} + ${codeDiff.label}` : String(output.source),
      title: command === "code_review" ? (lang === "en" ? "Code Review Report" : "代码评审报告") : (lang === "en" ? "Spec Review Report" : "规格评审报告"),
      lang,
    }),
    "utf8",
  );

  console.log(`Decision: ${review.decision}`);
  console.log(`Total Score: ${review.totalScore}`);
  console.log(`JSON: ${outputPath}`);
  console.log(`Report: ${reportPath}`);

  if (options.strict && review.decisionStatus !== "pass") {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
