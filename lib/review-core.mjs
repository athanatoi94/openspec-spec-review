import { spawn } from "node:child_process";
import { appendFile, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";


const DEFAULT_TIMEOUT_MS = 120000;
const APP_LOG_DIR = path.join(process.cwd(), ".runtime-logs");
const APP_LOG_FILE = path.join(APP_LOG_DIR, "review-api.log");

function getEnglishFlowConfig(flow) {
  if (flow === "代码变更对齐评审") {
    return {
      role: "You are a senior Spec Coding code review expert. Review the code diff against the OpenSpec design spec, identify missing implementation, over-implementation, spec drift, test gaps, and delivery risks.",
      dimensions: [
        { key: "spec_alignment", label: "Spec Alignment", hint: "Check whether the code diff implements the required behavior, contracts, boundaries, and acceptance criteria from proposal, design, tasks, and spec deltas." },
        { key: "scope_control", label: "Scope Control", hint: "Check whether the code introduces behavior, APIs, data structures, dependencies, or refactors not authorized by the spec." },
        { key: "implementation_correctness", label: "Implementation Correctness", hint: "Check core logic, error handling, state transitions, idempotency, concurrency, compatibility, and data consistency." },
        { key: "test_evidence", label: "Test Evidence", hint: "Check whether changed behavior is covered by tests, assertions, regression checks, or explicit verification evidence." },
        { key: "safety_delivery", label: "Safety & Delivery Risk", hint: "Check permissions, privacy, configuration, migrations, observability, rollback, release risk, and pre-launch freeze items." },
      ],
      questionsHint: "Prioritize actionable issues that the code author must fix or explain: spec drift, missing implementation, over-implementation, test gaps, and delivery risks.",
    };
  }

  if (flow === "技术方案准入") {
    return {
      role: "You are a senior technical design review expert. Evaluate whether a technical design is ready for implementation from architecture, implementation risk, and testability perspectives.",
      dimensions: [
        { key: "architecture_rationality", label: "Architecture Rationality", hint: "Check whether the main design is sound, responsibilities and boundaries are clear, critical paths are closed, and tradeoffs are coherent." },
        { key: "contract_state_rigor", label: "Contract & State Rigor", hint: "Check API/MQ/callback contracts, state transitions, idempotency, concurrency, retries, task convergence, and edge cases." },
        { key: "data_consistency_design", label: "Data & Consistency Design", hint: "Check schemas, field semantics, uniqueness, indexes, snapshots, data ownership, migration, and consistency strategy." },
        { key: "resilience_observability", label: "Resilience & Observability", hint: "Check failure handling, compensation, rollback, timeouts, logs, metrics, alerts, and troubleshooting readiness." },
        { key: "delivery_migration_readiness", label: "Delivery & Migration Readiness", hint: "Check configuration freeze items, release path, migration compatibility, rollback plan, impact scope, and implementation feasibility." },
      ],
      questionsHint: "Prioritize technical questions, dependency questions, boundary questions, and validation questions that the design author must answer.",
    };
  }

  if (flow === "测试用例准入") {
    return {
      role: "You are a senior test case review expert. Evaluate whether test cases are ready for execution from coverage, executability, and risk control perspectives.",
      dimensions: [
        { key: "core_flow_coverage", label: "Core Flow Coverage", hint: "Check whether main business flows, key roles, critical state transitions, and core paths are covered." },
        { key: "edge_case_coverage", label: "Edge & Negative Coverage", hint: "Check boundaries, exception flows, invalid inputs, compatibility cases, and negative scenarios." },
        { key: "assertion_quality", label: "Assertion Quality", hint: "Check expected results, validation points, pass/fail criteria, and failure detection quality." },
        { key: "execution_data_readiness", label: "Execution & Test Data Readiness", hint: "Check prerequisites, test environment, dependent services, test data, and execution preparation." },
        { key: "regression_risk_gate", label: "Regression Risk Gate", hint: "Check regression scope, risk priorities, pre-release validation, and defect interception capability." },
      ],
      questionsHint: "Prioritize coverage gaps, execution prerequisites, test data preparation, and acceptance criteria issues that test designers must resolve.",
    };
  }

  return {
    role: "You are a senior requirements review expert. Evaluate whether a product requirements spec is ready for design and implementation from engineering and testing perspectives.",
    dimensions: [
      { key: "goal_value_clarity", label: "Goal & Value Clarity", hint: "Check whether business goals, problem context, target users, success criteria, and expected value are clear." },
      { key: "scope_boundary_definition", label: "Scope & Boundary Definition", hint: "Check in-scope items, out-of-scope items, phases, role boundaries, and responsibility boundaries." },
      { key: "rule_exception_completeness", label: "Rules & Exceptions Completeness", hint: "Check business rules, state changes, boundary conditions, exception scenarios, and constraints." },
      { key: "acceptance_verifiability", label: "Acceptance Verifiability", hint: "Check whether acceptance criteria, outputs, pass/fail conditions, observability, and test checks are clear." },
      { key: "dependency_delivery_readiness", label: "Dependency & Delivery Readiness", hint: "Check upstream/downstream dependencies, data readiness, owners, external prerequisites, and delivery readiness." },
    ],
    questionsHint: "Prioritize business, boundary, rule, and acceptance questions that product owners must answer.",
  };
}

function getFlowConfig(flow, lang = "zh") {
  if (lang === "en") return getEnglishFlowConfig(flow);

  if (flow === "代码变更对齐评审") {
    return {
      role: "你是一位资深的 Spec Coding 代码变更评审专家，需要对照 OpenSpec 设计规格和实际代码 diff，判断代码变更是否忠实实现规格、是否存在过度实现或漏实现，并评估测试与交付风险。",
      dimensions: [
        { key: "spec_alignment", label: "规格对齐度", hint: "关注代码变更是否覆盖 proposal、design、tasks 和 spec delta 中要求的行为、契约、边界和验收标准。" },
        { key: "scope_control", label: "范围控制", hint: "关注代码是否引入规格未授权的行为、接口、数据结构、依赖或重构，避免 AI 过度实现。" },
        { key: "implementation_correctness", label: "实现正确性", hint: "关注核心逻辑、错误处理、状态流转、并发幂等、兼容性和数据一致性是否可靠。" },
        { key: "test_evidence", label: "测试证据", hint: "关注是否有与规格验收标准对应的测试、断言、回归覆盖和可验证证据。" },
        { key: "safety_delivery", label: "安全与交付风险", hint: "关注权限、隐私、配置、迁移、观测性、回滚、发布风险和上线前冻结项。" },
      ],
      questionsHint: "优先提出代码作者必须修正或解释的规格偏差、漏实现、过度实现、测试缺口和交付风险。",
    };
  }

  if (flow === "技术方案准入") {
    return {
      role: "你是一位资深的技术方案准入审核专家，需要从架构设计、实现风险和测试验证视角评估一份技术方案文档是否达到进入开发阶段的标准。",
      dimensions: [
        { key: "architecture_rationality", label: "主方案与架构合理性", hint: "关注总体方案是否成立、职责边界是否合理、主链路是否闭环、关键设计取舍是否自洽。" },
        { key: "contract_state_rigor", label: "契约与状态机严谨性", hint: "关注 API/MQ/callback 契约、状态流转、幂等、并发、重试、任务收敛和边界条件是否严谨。" },
        { key: "data_consistency_design", label: "数据模型与一致性设计", hint: "关注表结构、字段口径、唯一性约束、状态快照、数据归属和一致性设计是否充分。" },
        { key: "resilience_observability", label: "异常恢复与运维观测性", hint: "关注失败处理、补偿、回滚、超时、日志、监控、告警、排障和运维可观测性是否完备。" },
        { key: "delivery_migration_readiness", label: "实施与迁移可落地性", hint: "关注配置冻结项、发布路径、迁移兼容、回滚策略、影响范围和研发落地可执行性。" },
      ],
      questionsHint: "优先提出需要方案作者补充的技术问题、依赖问题、边界问题和验证问题。",
    };
  }

  if (flow === "测试用例准入") {
    return {
      role: "你是一位资深的测试用例准入审核专家，需要从覆盖率、可执行性和风险控制视角评估一份测试用例文档是否达到进入测试执行阶段的标准。",
      dimensions: [
        { key: "core_flow_coverage", label: "主链路覆盖完整度", hint: "关注主业务流程、关键角色、核心状态流转和关键路径是否覆盖完整。" },
        { key: "edge_case_coverage", label: "异常与边界覆盖完整度", hint: "关注边界值、异常流、错误输入、兼容场景和负向场景是否覆盖充分。" },
        { key: "assertion_quality", label: "断言与预期结果质量", hint: "关注预期结果、校验点、结果判定标准和失败识别能力是否清晰有效。" },
        { key: "execution_data_readiness", label: "执行前提与测试数据就绪度", hint: "关注前置条件、测试环境、依赖服务、测试数据和执行准备是否充分。" },
        { key: "regression_risk_gate", label: "回归组织与风险拦截能力", hint: "关注回归范围、风险优先级、发布前验证和缺陷拦截能力是否合理。" },
      ],
      questionsHint: "优先提出需要测试设计者补充的覆盖缺口、执行条件、数据准备和验收标准问题。",
    };
  }

  return {
    role: "你是一位资深的需求准入审核专家，需要从开发和测试视角评估一份产品需求文档是否达到进入研发阶段的标准。",
    dimensions: [
      { key: "goal_value_clarity", label: "目标与价值清晰度", hint: "关注业务目标、问题背景、用户价值、成功标准和收益预期是否清晰。" },
      { key: "scope_boundary_definition", label: "范围与边界定义", hint: "关注本期范围、排除项、阶段边界、角色边界和责任边界是否明确。" },
      { key: "rule_exception_completeness", label: "业务规则与异常完整性", hint: "关注业务规则、状态变化、边界条件、异常场景和约束是否完整。" },
      { key: "acceptance_verifiability", label: "验收与判定可验证性", hint: "关注验收标准、输出结果、判定条件、可观测性和测试校验方式是否清晰。" },
      { key: "dependency_delivery_readiness", label: "协作依赖与落地准备度", hint: "关注上下游依赖、数据准备、协作方职责、外部前提和落地准备度是否明确。" },
    ],
    questionsHint: "优先提出需要产品补充的业务问题、边界问题、规则问题和验收问题。",
  };
}

function buildCodeReviewPrompt({ specBundle, codeDiff, customSkills, diffLabel, lang = "zh" }) {
  const flow = "代码变更对齐评审";
  const flowConfig = getFlowConfig(flow, lang);
  const languageName = lang === "en" ? "English" : "中文";
  const decisionExample = lang === "en" ? "Pass" : "准入";
  const summaryExample = lang === "en" ? "One-sentence summary of code/spec alignment" : "一句话总结代码变更与规格的对齐情况";
  const noSkillsText = lang === "en" ? "No extra skills. Review from spec alignment, code quality, testing, and delivery perspectives." : "无额外补充技能，请按默认规格对齐、代码质量、测试与交付视角完成评审。";
  const dimensionLines = flowConfig.dimensions
    .map(({ key, label, hint }) => `- ${key}: ${label}，${hint}`)
    .join("\n");
  const dimensionSchemaLines = flowConfig.dimensions
    .map(({ key }) => `    "${key}": 0`)
    .join(",\n");

  return `
${flowConfig.role}

当前流程：${flow}

补充审核技能/关注点：
${customSkills || noSkillsText}

Output language: ${languageName}. All human-readable fields such as decision, summary, labels, reasons, evidence, risks, questions, why_it_matters, close_condition, engineering_focus, and test_focus must use ${languageName}. Machine fields must remain stable: decision_status must be one of pass|conditional|hold; quality gate status must be pass|warn|fail; severity must be blocking|freeze|suggestion.

请严格基于给定 OpenSpec 文档和代码 diff 进行分析，不要编造文档或 diff 中没有的信息。输出必须是合法 JSON，且不要包含 JSON 之外的任何解释文字。

Code Review 质量模型：
- Spec Alignment：每个核心代码变更都应能追踪到规格、设计、任务或验收标准。
- Scope Control：不应实现规格未授权的行为，不应引入与变更目标无关的重构或依赖。
- Contract Safety：接口、数据模型、状态机、错误处理和兼容策略应与设计规格一致。
- Test Evidence：新增或修改的行为应有测试、断言或明确的验证证据支撑。
- Delivery Safety：安全、权限、隐私、配置、迁移、观测、回滚和发布风险应被控制。

评审方式要求：
- 先从 OpenSpec 中提取应实现内容、明确非目标和验收标准，再逐项对照代码 diff。
- 明确指出漏实现、误实现、过度实现、测试缺失和上线风险，不要只给泛泛建议。
- 每个问题都要给出 evidence：优先引用规格文件名、diff 文件名或变更片段；没有则写“未在文档或 diff 中找到明确说明”。
- 如果某个代码变更无法追溯到规格，应作为范围控制风险提出。

JSON 输出硬性要求：
- 只能输出一个 JSON object，不能输出 markdown 代码块。
- 所有字段值都必须是 JSON 字面量：字符串、数字、数组或对象。
- 禁止在 JSON 中写 JavaScript 表达式、函数调用、字符串方法调用或注释。
- 禁止使用 .replace(...)、模板字符串、undefined、NaN、Infinity、尾逗号。

评分标准：
- dimension_scores:
${dimensionLines}
- total_score: 综合评分，0-100。

决策规则：
- total_score >= 85 且没有阻塞性规格偏差时，decision_status 输出 "pass"
- 70 <= total_score < 85 时，decision_status 输出 "conditional"
- total_score < 70 时，decision_status 输出 "hold"
- decision 是给人看的展示文案，必须使用 ${languageName}

JSON 结构必须符合以下 schema：
{
  "dimension_scores": {
${dimensionSchemaLines}
  },
  "total_score": 0,
  "decision_status": "pass",
  "decision": "${decisionExample}",
  "summary": "${summaryExample}",
  "quality_gates": [
    {
      "key": "spec_alignment",
      "label": "${lang === "en" ? "Spec Alignment" : "规格对齐"}",
      "status": "pass|warn|fail",
      "reason": "${lang === "en" ? "pass/warn/fail reason" : "通过/警告/失败原因"}",
      "evidence": "${lang === "en" ? "Spec or diff evidence; if absent, say no explicit evidence was found" : "规格或 diff 依据；没有则写未在文档或 diff 中找到明确说明"}"
    }
  ],
  "strengths": ["${lang === "en" ? "strength 1" : "亮点1"}", "${lang === "en" ? "strength 2" : "亮点2"}"],
  "risks": ["${lang === "en" ? "risk 1" : "风险1"}", "${lang === "en" ? "risk 2" : "风险2"}"],
  "product_questions": ["${lang === "en" ? "question to clarify 1" : "需要补充的问题1"}", "${lang === "en" ? "question 2" : "问题2"}"],
  "issue_questions": [
    {
      "severity": "blocking|freeze|suggestion",
      "category": "spec_alignment|scope|implementation|testability|delivery|security|data|architecture",
      "question": "${lang === "en" ? "Specific question or required fix for the code author; must be actionable" : "需要代码作者回答或修正的具体问题，必须可直接转为行动项"}",
      "why_it_matters": "${lang === "en" ? "Why this affects spec implementation, test verification, or delivery" : "为什么这个问题会影响规格实现、测试验证或上线交付"}",
      "evidence": "${lang === "en" ? "Spec or diff evidence; if absent, say no explicit evidence was found" : "规格或 diff 依据；没有则写未在文档或 diff 中找到明确说明"}",
      "owner": "engineering|test|product|ops|security|unknown",
      "close_condition": "${lang === "en" ? "Condition that closes this issue" : "满足什么条件即可关闭这个问题"}"
    }
  ],
  "engineering_focus": ["${lang === "en" ? "engineering focus 1" : "研发侧重点1"}", "${lang === "en" ? "engineering focus 2" : "研发侧重点2"}"],
  "test_focus": ["${lang === "en" ? "test focus 1" : "测试侧重点1"}", "${lang === "en" ? "test focus 2" : "测试侧重点2"}"]
}

待补充问题输出要求：
${flowConfig.questionsHint}

待评审 OpenSpec 文档如下：
${specBundle}

待评审代码变更如下：
# Diff Source: ${diffLabel}

${codeDiff}
`.trim();
}

function buildPrompt({ requirement, flow, customSkills, projectPath, lang = "zh" }) {
  const flowConfig = getFlowConfig(flow, lang);
  const languageName = lang === "en" ? "English" : "中文";
  const decisionExample = lang === "en" ? "Pass" : "准入";
  const summaryExample = lang === "en" ? "One-sentence summary of the current spec maturity" : "一句话总结当前需求成熟度";
  const noSkillsText = lang === "en" ? "No extra skills. Review from engineering and testing perspectives." : "无额外补充技能，请按默认研发与测试视角完成评审。";
  const dimensionLines = flowConfig.dimensions
    .map(({ key, label, hint }) => `- ${key}: ${label}，${hint}`)
    .join("\n");
  const dimensionSchemaLines = flowConfig.dimensions
    .map(({ key }) => `    "${key}": 0`)
    .join(",\n");
  const projectContextBlock =
    flow === "技术方案准入" && projectPath
      ? `
项目上下文：
当前技术方案对应的本地项目路径：${projectPath}

评审时请把这个路径视为该技术方案准备落地的目标项目上下文。即使你不能直接读取本地代码，也要结合这个项目背景去判断方案可实施性、影响范围、改造复杂度、潜在耦合点以及需要作者补充的实现细节。
`.trim()
      : "";
  const sourceBlock = `
文档来源：本地 OpenSpec / Markdown 文件
待评审文档正文：
${requirement}
`.trim();

  return `
${flowConfig.role}

当前流程：${flow}

${projectContextBlock}

补充审核技能/关注点：
${customSkills || noSkillsText}

Output language: ${languageName}. All human-readable fields such as decision, summary, labels, reasons, evidence, risks, questions, why_it_matters, close_condition, engineering_focus, and test_focus must use ${languageName}. Machine fields must remain stable: decision_status must be one of pass|conditional|hold; quality gate status must be pass|warn|fail; severity must be blocking|freeze|suggestion.

请严格基于给定文档进行分析，不要编造需求中没有的信息。输出必须是合法 JSON，且不要包含 JSON 之外的任何解释文字。

Spec Coding 质量模型：
- Intent Contract：目标、用户、成功标准必须清楚，不能只罗列功能。
- Boundary Contract：本期范围、非目标、后续阶段、待冻结项必须可区分，防止 AI 过度实现。
- Executable Acceptance：验收标准必须尽量二元可判定，能映射到测试、日志、指标或数据状态。
- Context Anchoring：必须说明关键上下文、既有约束、依赖、owner、版本/环境和已知决策。
- Traceability：重要需求应能追踪到设计决策、实现任务和测试验证，避免需求漏实现或任务无来源。
- Safety & Delivery：安全、权限、数据、可观测性、灰度、回滚和上线冻结项要有最低可交付说明。

评审方式要求：
- 先判断文档是否能作为 AI Coding Agent 的执行契约，再判断它是否像传统文档一样完整。
- 对每个问题都要说明为什么会影响开发、测试或上线，避免提出“请补充细节”这类泛泛问题。
- 优先输出能被作者直接关闭的问题：问题必须包含缺口、影响、建议 owner、关闭条件。
- 每条阻塞/冻结问题都应尽量给出 evidence；如果原文没有依据，evidence 写“未在文档中找到明确说明”。
- 不要把已声明的 Placeholder 或 Not Included 当作遗漏；要评估其冻结时点和风险是否合理。

JSON 输出硬性要求：
- 只能输出一个 JSON object，不能输出 markdown 代码块。
- 所有字段值都必须是 JSON 字面量：字符串、数字、数组或对象。
- 禁止在 JSON 中写 JavaScript 表达式、函数调用、字符串方法调用或注释。
- 禁止使用 .replace(...)、模板字符串、undefined、NaN、Infinity、尾逗号。

评分标准：
- dimension_scores:
${dimensionLines}
- total_score: 综合评分，0-100。

打分锚点要求：
- 必须主动拉开分差，不要把大多数文档默认打在 60-80 分之间。
- 对于可正常评审的文档，各 dimension score 和 total_score 应尽量分布在 50-100 区间。
- 50 以下只用于极端不合格、内容严重缺失、几乎无法继续评审的情况。
- 评审时必须区分三类状态：Accomplished（已明确落地方案或规则）、Placeholder（已识别但暂未冻结，后续补充即可）、Not Included（当前阶段明确不包含或尚无需展开）。
- Placeholder 不应按“缺失”重罚；如果文档已经明确列出待冻结项、后续联调项、配置待定项、上线前补齐项，默认视为已被识别的 Placeholder，而不是遗漏。
- Not Included 也不应默认扣分；如果某项对当前阶段不是阻塞项，或者文档已明确写明“本期不做 / 后续不做 / 不在当前范围”，应视为合理边界，而不是缺陷。
- 对技术方案文档，重点判断主链路、状态机、接口契约、数据结构、异常处理、补偿回滚、验收口径是否足够支撑研发启动，而不是要求它像实施手册一样覆盖所有配置值、联调细节和运营细节。
- 如果主体方案完整、关键链路闭环、依赖与待冻结项显式列出，通常应落在 85 分以上；只有当关键主链路、核心状态流转、接口契约、数据模型或阻塞性依赖缺失时，才应明显降到 80 分以下。
- 50-59：存在明显缺口，当前内容不足以支持进入下一阶段。
- 60-69：存在较大缺失或关键风险，暂不建议直接进入下一阶段。
- 70-79：主体方向基本可行，但仍有多项重要信息缺失，需要补充后再推进。
- 80-89：整体较完整，仅有少量非阻断性缺口，可以补充后较快进入下一阶段。
- 90-100：文档质量高，关键信息充分，风险和验证路径清晰，已接近可直接准入。
- 评分要与缺失严重度强绑定：如果存在关键前提缺失、核心流程不清、验收标准缺失、异常处理缺失、发布回滚缺失等问题，不能给高分。

决策规则：
- total_score >= 85 且没有严重缺失时，decision_status 输出 "pass"
- 70 <= total_score < 85 时，decision_status 输出 "conditional"
- total_score < 70 时，decision_status 输出 "hold"
- decision 是给人看的展示文案，必须使用 ${languageName}

JSON 结构必须符合以下 schema：
{
  "dimension_scores": {
${dimensionSchemaLines}
  },
  "total_score": 0,
  "decision_status": "pass",
  "decision": "${decisionExample}",
  "summary": "${summaryExample}",
  "quality_gates": [
    {
      "key": "intent_contract",
      "label": "${lang === "en" ? "Intent Contract" : "意图契约"}",
      "status": "pass|warn|fail",
      "reason": "${lang === "en" ? "pass/warn/fail reason" : "通过/警告/失败原因"}",
      "evidence": "${lang === "en" ? "Source evidence; if absent, say no explicit evidence was found" : "原文依据；没有则写未在文档中找到明确说明"}"
    }
  ],
  "strengths": ["${lang === "en" ? "strength 1" : "亮点1"}", "${lang === "en" ? "strength 2" : "亮点2"}"],
  "risks": ["${lang === "en" ? "risk 1" : "风险1"}", "${lang === "en" ? "risk 2" : "风险2"}"],
  "product_questions": ["${lang === "en" ? "question to clarify 1" : "需要补充的问题1"}", "${lang === "en" ? "question 2" : "问题2"}"],
  "issue_questions": [
    {
      "severity": "blocking|freeze|suggestion",
      "category": "intent|boundary|acceptance|context|traceability|delivery|security|testability|architecture|data",
      "question": "${lang === "en" ? "Specific question the author must answer; must be actionable" : "需要作者回答的具体问题，必须可直接转为行动项"}",
      "why_it_matters": "${lang === "en" ? "Why this affects AI coding, engineering implementation, testing, or delivery" : "为什么这个问题会影响 AI 编码、研发实现、测试验证或上线交付"}",
      "evidence": "${lang === "en" ? "Source evidence; if absent, say no explicit evidence was found" : "原文依据；没有则写未在文档中找到明确说明"}",
      "owner": "product|engineering|test|ops|security|unknown",
      "close_condition": "${lang === "en" ? "Condition that closes this issue" : "满足什么条件即可关闭这个问题"}"
    }
  ],
  "engineering_focus": ["${lang === "en" ? "engineering focus 1" : "研发侧重点1"}", "${lang === "en" ? "engineering focus 2" : "研发侧重点2"}"],
  "test_focus": ["${lang === "en" ? "test focus 1" : "测试侧重点1"}", "${lang === "en" ? "test focus 2" : "测试侧重点2"}"]
}

待补充问题输出要求：
${flowConfig.questionsHint}

输出问题时也要区分：
- 阻塞性问题：会影响当前阶段是否能继续推进
- 冻结类问题：当前可先进入研发，但联调前或上线前必须冻结
- 建议优化项：不影响当前准入，只是进一步提高质量

问题质量要求：
- 不合格问题示例：“请补充异常场景。”
- 合格问题示例：“【阻塞｜验收】支付失败后订单状态是否保持待支付、关闭还是进入异常单？为什么重要：状态不明确会导致实现和测试断言不一致。关闭条件：补充失败状态、用户提示、重试入口和数据校验方式。”
- issue_questions 至少输出 3 条；如果文档质量很高，也要输出 1-2 条建议优化项。

待评审输入如下：
${sourceBlock}
`.trim();
}

function clampScore(value) {
  const numeric = Number(value);
  if (Number.isNaN(numeric)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(numeric)));
}

function ensureList(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (value == null) {
    return [];
  }
  const text = String(value).trim();
  return text ? [text] : [];
}

function cleanText(value, fallback = "") {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function normalizeStatus(value) {
  const status = cleanText(value).toLowerCase();
  if (["pass", "warn", "fail"].includes(status)) return status;
  if (["通过", "已通过"].includes(status)) return "pass";
  if (["警告", "需关注"].includes(status)) return "warn";
  if (["失败", "不通过", "未通过"].includes(status)) return "fail";
  return "warn";
}

function normalizeSeverity(value) {
  const severity = cleanText(value).toLowerCase();
  if (["blocking", "blocker", "阻塞", "阻塞性问题"].includes(severity)) return "blocking";
  if (["freeze", "freezing", "冻结", "冻结类问题"].includes(severity)) return "freeze";
  if (["suggestion", "suggest", "建议", "建议优化项"].includes(severity)) return "suggestion";
  return "suggestion";
}

function normalizeQualityGates(payload, lang = "zh") {
  const fallbackLabel = lang === "en" ? "Quality Gate" : "质量门禁";
  const fallbackReason = lang === "en" ? "No reason provided." : "未提供原因。";
  const fallbackEvidence = lang === "en" ? "No explicit evidence found in the provided documents or diff." : "未在文档中找到明确说明";
  const gates = Array.isArray(payload.quality_gates) ? payload.quality_gates : [];
  return gates
    .map((gate) => {
      if (!gate || typeof gate !== "object") return null;
      return {
        key: cleanText(gate.key, "unknown"),
        label: cleanText(gate.label, cleanText(gate.key, fallbackLabel)),
        status: normalizeStatus(gate.status),
        reason: cleanText(gate.reason, fallbackReason),
        evidence: cleanText(gate.evidence, fallbackEvidence),
      };
    })
    .filter(Boolean);
}

function normalizeIssueQuestions(payload, lang = "zh") {
  const structured = Array.isArray(payload.issue_questions) ? payload.issue_questions : [];
  const normalized = structured
    .map((item) => {
      if (!item || typeof item !== "object") {
        const question = cleanText(item);
        return question
          ? {
              severity: "suggestion",
              category: "unknown",
              question,
              whyItMatters: lang === "en" ? "No impact explanation provided." : "未提供影响说明。",
              evidence: lang === "en" ? "No explicit evidence found in the provided documents or diff." : "未在文档中找到明确说明",
              owner: "unknown",
              closeCondition: lang === "en" ? "Close after the required information is provided." : "补充问题所需信息后关闭。",
            }
          : null;
      }

      const question = cleanText(item.question);
      if (!question) return null;

      return {
        severity: normalizeSeverity(item.severity),
        category: cleanText(item.category, "unknown"),
        question,
        whyItMatters: cleanText(item.why_it_matters ?? item.whyItMatters, lang === "en" ? "No impact explanation provided." : "未提供影响说明。"),
        evidence: cleanText(item.evidence, lang === "en" ? "No explicit evidence found in the provided documents or diff." : "未在文档中找到明确说明"),
        owner: cleanText(item.owner, "unknown"),
        closeCondition: cleanText(item.close_condition ?? item.closeCondition, lang === "en" ? "Close after the required information is provided." : "补充问题所需信息后关闭。"),
      };
    })
    .filter(Boolean);

  if (normalized.length > 0) return normalized;

  return ensureList(payload.product_questions).map((question) => ({
    severity: "suggestion",
    category: "unknown",
    question,
    whyItMatters: lang === "en" ? "Converted from legacy questions; no impact explanation provided." : "由旧版待补充问题转换，未提供影响说明。",
    evidence: lang === "en" ? "No explicit evidence found in the provided documents or diff." : "未在文档中找到明确说明",
    owner: "unknown",
    closeCondition: lang === "en" ? "Close after the required information is provided." : "补充问题所需信息后关闭。",
  }));
}

function inferDecisionStatus(totalScore) {
  if (totalScore >= 85) return "pass";
  if (totalScore >= 70) return "conditional";
  return "hold";
}

function localizeDecision(status, lang = "zh") {
  if (lang === "en") {
    if (status === "pass") return "Pass";
    if (status === "conditional") return "Conditional Pass";
    return "Hold";
  }
  if (status === "pass") return "准入";
  if (status === "conditional") return "补充后准入";
  return "暂缓准入";
}

function normalizeDecisionStatus(value, totalScore) {
  const status = cleanText(value).toLowerCase();
  if (["pass", "passed", "准入", "通过"].includes(status)) return "pass";
  if (["conditional", "conditional_pass", "conditional pass", "补充后准入", "有条件准入"].includes(status)) return "conditional";
  if (["hold", "blocked", "defer", "deferred", "暂缓准入", "不准入", "未通过"].includes(status)) return "hold";
  return inferDecisionStatus(totalScore);
}

function normalizeDimensionScores(payload, flow, lang = "zh") {
  const { dimensions } = getFlowConfig(flow, lang);
  const source = payload.dimension_scores && typeof payload.dimension_scores === "object" ? payload.dimension_scores : {};

  const legacyFallback = (() => {
    if (flow === "需求准入") {
      return {
        goal_value_clarity: payload.technical_score,
        scope_boundary_definition: payload.completeness_score,
        rule_exception_completeness: payload.completeness_score,
        acceptance_verifiability: payload.test_score,
        dependency_delivery_readiness: payload.technical_score,
      };
    }

    if (flow === "技术方案准入") {
      return {
        architecture_rationality: payload.technical_score,
        contract_state_rigor: payload.completeness_score,
        data_consistency_design: payload.completeness_score,
        resilience_observability: payload.test_score,
        delivery_migration_readiness: payload.test_score,
      };
    }

    if (flow === "代码变更对齐评审") {
      return {
        spec_alignment: payload.completeness_score,
        scope_control: payload.completeness_score,
        implementation_correctness: payload.technical_score,
        test_evidence: payload.test_score,
        safety_delivery: payload.test_score,
      };
    }

    return {
      core_flow_coverage: payload.technical_score,
      edge_case_coverage: payload.completeness_score,
      assertion_quality: payload.test_score,
      execution_data_readiness: payload.test_score,
      regression_risk_gate: payload.completeness_score,
    };
  })();

  return dimensions.map((dimension) => ({
    key: dimension.key,
    label: dimension.label,
    score: clampScore(source[dimension.key] ?? legacyFallback[dimension.key]),
  }));
}

function normalizeReview(payload, flow, lang = "zh") {
  const dimensionScores = normalizeDimensionScores(payload, flow, lang);
  const totalScore = clampScore(
    payload.total_score ?? Math.round(dimensionScores.reduce((sum, item) => sum + item.score, 0) / dimensionScores.length),
  );

  const decisionStatus = normalizeDecisionStatus(payload.decision_status ?? payload.decisionStatus ?? payload.decision, totalScore);
  const issueQuestions = normalizeIssueQuestions(payload, lang);

  return {
    dimensionScores,
    qualityGates: normalizeQualityGates(payload, lang),
    totalScore,
    decisionStatus,
    decision_status: decisionStatus,
    decision: String(payload.decision || "").trim() || localizeDecision(decisionStatus, lang),
    summary: String(payload.summary || "").trim() || (lang === "en" ? "No summary provided." : "未提供总结。"),
    strengths: ensureList(payload.strengths),
    risks: ensureList(payload.risks),
    productQuestions: issueQuestions.map((item) => formatIssueQuestion(item, lang)),
    issueQuestions,
    engineeringFocus: ensureList(payload.engineering_focus),
    testFocus: ensureList(payload.test_focus),
  };
}

function formatIssueQuestion(item, lang = "zh") {
  if (lang === "en") {
    const severityLabel = item.severity === "blocking" ? "Blocking" : item.severity === "freeze" ? "Freeze" : "Suggestion";
    return `[${severityLabel} | ${item.category}] ${item.question} Impact: ${item.whyItMatters} Close condition: ${item.closeCondition}`;
  }
  const severityLabel = item.severity === "blocking" ? "阻塞" : item.severity === "freeze" ? "冻结" : "建议";
  return `【${severityLabel}｜${item.category}】${item.question} 影响：${item.whyItMatters} 关闭条件：${item.closeCondition}`;
}


function getJsonObjectText(rawText) {
  const text = rawText.trim();
  const fencedMatch = text.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
  return fencedMatch?.[1] ?? text.match(/(\{[\s\S]*\})/)?.[1] ?? text;
}

function repairJsonLikeOutput(objectText) {
  return objectText
    .replace(/("(?:\\.|[^"\\])*")\s*\.replace\(\s*"(?:\\.|[^"\\])*"\s*,\s*"(?:\\.|[^"\\])*"\s*\)/g, "$1")
    .replace(/,\s*([}\]])/g, "$1")
    .trim();
}

function extractJsonPayload(rawText) {
  const objectText = getJsonObjectText(rawText);

  try {
    return {
      payload: JSON.parse(objectText),
      repaired: false,
    };
  } catch (initialError) {
    const repairedText = repairJsonLikeOutput(objectText);

    if (repairedText === objectText) {
      throw initialError;
    }

    try {
      return {
        payload: JSON.parse(repairedText),
        repaired: true,
        repairReason: initialError.message,
      };
    } catch {
      throw initialError;
    }
  }
}

async function writeAppLog(event, payload) {
  try {
    await mkdir(APP_LOG_DIR, { recursive: true });
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      event,
      ...payload,
    });
    await appendFile(APP_LOG_FILE, `${line}\n`, "utf8");
  } catch {
    // Ignore logging failures to avoid breaking review requests.
  }
}

async function runCodex(prompt) {
  const outputDir = await mkdtemp(path.join(os.tmpdir(), "opsx-review-"));
  const outputFile = path.join(outputDir, "last-message.txt");
  const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  await writeAppLog("codex_start", {
    requestId,
    outputFile,
    promptPreview: prompt.slice(0, 1200),
  });

  return new Promise((resolve, reject) => {
    const child = spawn("codex", ["exec", "--color", "never", "--skip-git-repo-check", "-o", outputFile, "-"], {
      stdio: ["pipe", "pipe", "pipe"],
      env: process.env,
    });

    let stdout = "";
    let stderr = "";
    let finished = false;

    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      child.kill("SIGTERM");
      void writeAppLog("codex_timeout", {
        requestId,
        timeoutMs: DEFAULT_TIMEOUT_MS,
      });
      reject(new Error(`codex 调用超过 ${DEFAULT_TIMEOUT_MS / 1000} 秒，已中止。`));
    }, DEFAULT_TIMEOUT_MS);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", (error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      void writeAppLog("codex_process_error", {
        requestId,
        message: error.message,
      });
      reject(error);
    });

    child.on("close", async (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);

      try {
        const fileOutput = await readFile(outputFile, "utf8").catch(() => "");
        await rm(outputDir, { recursive: true, force: true });

        await writeAppLog("codex_finish", {
          requestId,
          code,
          stdout,
          stderr,
          fileOutput,
        });

        resolve({
          code,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          fileOutput: fileOutput.trim(),
        });
      } catch (error) {
        await writeAppLog("codex_cleanup_error", {
          requestId,
          message: error instanceof Error ? error.message : String(error),
        });
        reject(error);
      }
    });

    child.stdin.write(prompt);
    child.stdin.end();
  });
}

function resolveChatCompletionsEndpoint(apiBase) {
  const base = String(apiBase || "").trim().replace(/\/+$/, "");
  if (!base) {
    throw new Error("openai-compatible runner requires --api-base or a runner default.");
  }
  if (base.endsWith("/chat/completions")) return base;
  return `${base}/chat/completions`;
}

async function runOpenAICompatible(prompt, { apiBase, apiKey = "", model }) {
  if (!model) {
    throw new Error("openai-compatible runner requires --model.");
  }

  const endpoint = resolveChatCompletionsEndpoint(apiBase);
  const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const headers = {
    "content-type": "application/json",
  };

  if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }

  await writeAppLog("openai_compatible_start", {
    requestId,
    endpoint,
    model,
    promptPreview: prompt.slice(0, 1200),
  });

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0,
    }),
  });

  const responseText = await response.text();

  if (!response.ok) {
    await writeAppLog("openai_compatible_error", {
      requestId,
      status: response.status,
      responseText: responseText.slice(0, 2000),
    });
    throw new Error(`openai-compatible runner failed with HTTP ${response.status}: ${responseText.slice(0, 1000)}`);
  }

  const data = JSON.parse(responseText);
  const content = data?.choices?.[0]?.message?.content || data?.choices?.[0]?.text || "";

  await writeAppLog("openai_compatible_finish", {
    requestId,
    contentPreview: String(content).slice(0, 2000),
  });

  return {
    code: 0,
    stdout: String(content).trim(),
    stderr: "",
    fileOutput: "",
  };
}


export {
  buildCodeReviewPrompt,
  buildPrompt,
  extractJsonPayload,
  getFlowConfig,
  normalizeReview,
  runCodex,
  runOpenAICompatible,
  writeAppLog,
};
