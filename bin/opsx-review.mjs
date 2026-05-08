#!/usr/bin/env node

import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import process from "node:process";
import { promisify } from "node:util";

import { buildCodeReviewPrompt, buildPrompt, extractJsonPayload, normalizeReview, runCodex } from "../lib/review-core.mjs";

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
  opsx-review init [--root <dir>]
  opsx-review spec_review --change <change-id> [--flow requirement|technical|testcase]
  opsx-review code_review --change <change-id> [--base <ref>] [--head <ref>]
  opsx-review --change <change-id> [--flow requirement|technical|testcase]
  opsx-review --file <path> [--flow requirement|technical|testcase]

Options:
  init                 Install command templates, skills, and npm script into target root.
  spec_review          Review OpenSpec documents before implementation.
  code_review          Review code changes against an OpenSpec change.
  --change <id>        Review openspec/changes/<id> as one spec bundle.
  --file <path>        Review a single markdown/text file. Can be repeated.
  --root <dir>         Target project root. Defaults to current working directory.
  --flow <flow>        requirement, technical, testcase, or Chinese flow name.
  --skills <dir>       Append markdown files in a skills directory.
  --project-path <dir> Add target project context for technical review.
  --diff <path>        Read a pre-generated diff file for code_review.
  --base <ref>         Git base ref for code_review. Defaults to HEAD when omitted.
  --head <ref>         Git head ref for code_review. Used with --base.
  --staged             Review staged changes with git diff --cached.
  --out <path>         Write structured JSON result. Defaults beside the reviewed change.
  --report <path>      Write markdown report. Defaults beside JSON output.
  --strict             Exit 1 unless decision is 准入.
`;
}

function parseArgs(argv) {
  const options = { files: [] };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "init") options.command = "init";
    else if (["spec_review", "spec-review", "review"].includes(arg)) options.command = "spec_review";
    else if (["code_review", "code-review"].includes(arg)) options.command = "code_review";
    else if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--strict") options.strict = true;
    else if (arg === "--staged") options.staged = true;
    else if (arg === "--change") options.change = argv[++index];
    else if (arg === "--file") options.files.push(argv[++index]);
    else if (arg === "--root") options.root = argv[++index];
    else if (arg === "--flow") options.flow = argv[++index];
    else if (arg === "--skills") options.skillsDir = argv[++index];
    else if (arg === "--project-path") options.projectPath = argv[++index];
    else if (arg === "--diff") options.diff = argv[++index];
    else if (arg === "--base") options.base = argv[++index];
    else if (arg === "--head") options.head = argv[++index];
    else if (arg === "--out") options.out = argv[++index];
    else if (arg === "--report") options.report = argv[++index];
    else throw new Error(`未知参数：${arg}`);
  }

  return options;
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

async function readSkills(skillsDir, rootDir) {
  if (!skillsDir) return "";
  const files = await listMarkdownFiles(resolveFromRoot(skillsDir, rootDir));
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
  await writeFile(packagePath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
}

async function initProject(rootDir) {
  await mkdir(path.join(rootDir, "review-skills"), { recursive: true });
  await mkdir(path.join(rootDir, "openspec"), { recursive: true });
  await mkdir(path.join(rootDir, ".codex", "prompts"), { recursive: true });
  await mkdir(path.join(rootDir, ".claude", "commands"), { recursive: true });

  await copyDirectory(path.join(PACKAGE_DIR, "review-skills"), path.join(rootDir, "review-skills"));
  await copyFile(path.join(PACKAGE_DIR, "commands", "codex", "opsx-review.md"), path.join(rootDir, ".codex", "prompts", "opsx-review.md"));
  await copyFile(path.join(PACKAGE_DIR, "commands", "codex", "opsx-spec-review.md"), path.join(rootDir, ".codex", "prompts", "opsx-spec-review.md"));
  await copyFile(path.join(PACKAGE_DIR, "commands", "codex", "opsx-code-review.md"), path.join(rootDir, ".codex", "prompts", "opsx-code-review.md"));
  await copyFile(path.join(PACKAGE_DIR, "commands", "claude", "opsx-review.md"), path.join(rootDir, ".claude", "commands", "opsx-review.md"));
  await copyFile(path.join(PACKAGE_DIR, "commands", "claude", "opsx-spec-review.md"), path.join(rootDir, ".claude", "commands", "opsx-spec-review.md"));
  await copyFile(path.join(PACKAGE_DIR, "commands", "claude", "opsx-code-review.md"), path.join(rootDir, ".claude", "commands", "opsx-code-review.md"));
  await writeFile(
    path.join(rootDir, "openspec", "OPSX_REVIEW.md"),
    `# OPSX Review\n\nThis project is configured to use \`opsx-review\` as OpenSpec review gates.\n\n## Spec Review\n\n\`/opsx:spec_review\` reviews OpenSpec documents before implementation.\n\n\`\`\`bash\nnpm run openspec:spec-review -- --change <change-id> --flow requirement --skills review-skills --strict\n\`\`\`\n\n## Code Review\n\n\`/opsx:code_review\` reviews code changes against the OpenSpec change.\n\n\`\`\`bash\nnpm run openspec:code-review -- --change <change-id> --base main --skills review-skills --strict\n\`\`\`\n`,
    "utf8",
  );
  await writePackageScript(rootDir);

  console.log(`Installed opsx-review into ${rootDir}`);
  console.log("Try: npm run openspec:spec-review -- --help");
}

function toMarkdownReport({ review, sourceLabel, title = "Spec Review Report" }) {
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

  const list = (items) => (items.length ? items.map((item) => `- ${item}`).join("\n") : "- 无");

  return `# ${title}

- Source: ${sourceLabel}
- Decision: ${review.decision}
- Total Score: ${review.totalScore}
- Summary: ${review.summary}

## Dimension Scores

| Dimension | Score |
| --- | ---: |
${dimensions}

## Quality Gates

| Gate | Status | Reason | Evidence |
| --- | --- | --- | --- |
${gates || "| 无 | - | - | - |"}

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

  if (options.help) {
    console.log(usage());
    return;
  }

  if (command === "init") {
    await initProject(rootDir);
    return;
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
  const customSkills = await readSkills(options.skillsDir, rootDir);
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
      })
    : buildPrompt({
        requirement: source.requirement,
        flow,
        customSkills,
        projectPath: options.projectPath ? resolveFromRoot(options.projectPath, rootDir) : "",
      });

  const result = await runCodex(prompt);
  const structuredOutput = result.fileOutput || result.stdout;

  if (!structuredOutput) {
    throw new Error(result.stderr || `codex 执行失败，退出码 ${result.code}。`);
  }

  const { payload, repaired } = extractJsonPayload(structuredOutput);
  const review = normalizeReview(payload, flow);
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
      title: command === "code_review" ? "Code Review Report" : "Spec Review Report",
    }),
    "utf8",
  );

  console.log(`Decision: ${review.decision}`);
  console.log(`Total Score: ${review.totalScore}`);
  console.log(`JSON: ${outputPath}`);
  console.log(`Report: ${reportPath}`);

  if (options.strict && review.decision !== "准入") {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
