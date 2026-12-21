// The project board for sessions whose GitHub token reaches only this repository's routes, not a
// user's project (see `scripts/board.sh`). Runs in the Board workflow (`.github/workflows/board.yml`)
// with a token that can read and write the user's Projects. No dependencies: Node's own fetch.
//
// The repository is public, so everything this prints is public: it prints only this repository's
// issues and pull requests, never a draft item or an item of another repository (both private to
// the board), only their count.
//
//   node board.mjs list [filters...]          open milestones, then one line per board item
//   node board.mjs set <issue> Field=value... set fields on one issue; adds it to the board first
//   node board.mjs fields                     the board's fields and their options
//
// Filters for list, each `key:value`: `days:N` (current: starts within N days and is open, or is
// overdue), `milestone:N`, `closed` (include closed issues), and any field by name, e.g.
// `horizon:now`, `who:Jan`, `status:"In progress"`. `field:-` matches an empty field.

const BUILTIN = new Set([
  "Title",
  "Assignees",
  "Labels",
  "Linked pull requests",
  "Milestone",
  "Repository",
  "Reviewers",
  "Parent issue",
  "Sub-issues progress",
])

/** The field types `set` can write; the others (Created, Updated, Closed...) are not shown. */
const SETTABLE = new Set(["SINGLE_SELECT", "DATE", "NUMBER", "TEXT", "ITERATION"])

/** Columns shown first, in this order; any other custom field follows, by its position on the board. */
const FIRST = ["Status", "Who", "Horizon", "Start", "Target"]

export function makeGql(token, fetchImpl = fetch) {
  return async function gql(query, variables = {}) {
    const res = await fetchImpl("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        authorization: `bearer ${token}`,
        "content-type": "application/json",
        "user-agent": "strm-board",
      },
      body: JSON.stringify({ query, variables }),
    })
    const json = await res.json()
    if (!res.ok || json.errors) {
      throw new Error(`GraphQL: ${JSON.stringify(json.errors ?? json)}`)
    }
    return json.data
  }
}

const FIELDS = `
  fields(first: 50) {
    nodes {
      ... on ProjectV2FieldCommon { id name dataType }
      ... on ProjectV2SingleSelectField { options { id name } }
      ... on ProjectV2IterationField { configuration { iterations { id title } } }
    }
  }`

export async function getProject(gql, owner, number) {
  const data = await gql(
    `query($owner: String!, $number: Int!) {
      user(login: $owner) { projectV2(number: $number) { id title ${FIELDS} } }
    }`,
    { owner, number }
  )
  const project = data.user?.projectV2
  if (!project) throw new Error(`No project ${number} for ${owner}`)
  return project
}

export async function getItems(gql, owner, number) {
  const items = []
  let after = null
  do {
    const data = await gql(
      `query($owner: String!, $number: Int!, $after: String) {
        user(login: $owner) { projectV2(number: $number) {
          items(first: 100, after: $after) {
            pageInfo { hasNextPage endCursor }
            nodes {
              content {
                __typename
                ... on Issue { number title state repository { nameWithOwner } milestone { number title } }
                ... on PullRequest { number title state repository { nameWithOwner } milestone { number title } }
                ... on DraftIssue { title }
              }
              fieldValues(first: 30) { nodes {
                __typename
                ... on ProjectV2ItemFieldSingleSelectValue { name field { ... on ProjectV2FieldCommon { name } } }
                ... on ProjectV2ItemFieldDateValue { date field { ... on ProjectV2FieldCommon { name } } }
                ... on ProjectV2ItemFieldTextValue { text field { ... on ProjectV2FieldCommon { name } } }
                ... on ProjectV2ItemFieldNumberValue { number field { ... on ProjectV2FieldCommon { name } } }
                ... on ProjectV2ItemFieldIterationValue { title field { ... on ProjectV2FieldCommon { name } } }
              } }
            }
          }
        } }
      }`,
      { owner, number, after }
    )
    const page = data.user.projectV2.items
    items.push(...page.nodes)
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null
  } while (after)
  return items.map(flattenItem)
}

export function flattenItem(node) {
  const c = node.content ?? {}
  const fields = {}
  for (const v of node.fieldValues.nodes) {
    const name = v.field?.name
    if (!name || BUILTIN.has(name)) continue
    const value = v.name ?? v.date ?? v.text ?? v.number ?? v.title
    if (value !== undefined && value !== null) fields[name] = String(value)
  }
  return {
    type: c.__typename ?? "Unknown",
    number: c.number ?? null,
    title: c.title ?? "",
    state: c.state ?? "OPEN",
    repo: c.repository?.nameWithOwner ?? null,
    milestone: c.milestone ? { number: c.milestone.number, title: c.milestone.title } : null,
    fields,
  }
}

/** Parses `key:value` filters. Unknown keys are field names, matched without case. */
export function parseFilters(args) {
  const f = { days: null, milestone: null, closed: false, fields: [] }
  for (const arg of args) {
    if (arg === "closed" || arg === "all") {
      f.closed = true
      continue
    }
    const i = arg.indexOf(":")
    if (i < 1) throw new Error(`Not a filter: "${arg}". Use key:value, e.g. days:14 or horizon:now`)
    const key = arg.slice(0, i).toLowerCase()
    const value = arg.slice(i + 1)
    if (key === "days") {
      if (!/^\d+$/.test(value)) throw new Error(`days:N takes a number of days, not "${value}"`)
      f.days = Number(value)
    } else if (key === "milestone" || key === "m") {
      f.milestone = value
    } else {
      f.fields.push({ key, value: value.toLowerCase() })
    }
  }
  return f
}

function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/**
 * Current within N days: open and overdue (Target before today), or its window touches the next
 * N days (Start, or Target when there is no Start, on or before today + N, and Target, if set, not
 * before today). An item with no dates is never current.
 */
export function isCurrent(item, today, days) {
  const start = item.fields.Start
  const target = item.fields.Target
  if (!start && !target) return false
  if (target && target < today) return item.state === "OPEN"
  const horizon = addDays(today, days)
  return (start ?? target) <= horizon
}

export function filterItems(items, filters, today) {
  return items.filter((item) => {
    if (!filters.closed && item.state !== "OPEN") return false
    if (filters.days !== null && !isCurrent(item, today, filters.days)) return false
    if (filters.milestone !== null) {
      const m = item.milestone
      const want = filters.milestone.toLowerCase()
      if (want === "-") {
        if (m) return false
      } else if (!m || (String(m.number) !== want && !m.title.toLowerCase().startsWith(want))) {
        return false
      }
    }
    for (const { key, value } of filters.fields) {
      const name = Object.keys(item.fields).find((k) => k.toLowerCase() === key)
      const have = name ? item.fields[name].toLowerCase() : ""
      if (value === "-" ? have !== "" : have !== value) return false
    }
    return true
  })
}

function boardFields(project) {
  return project.fields.nodes.filter(
    (f) => f.name && !BUILTIN.has(f.name) && SETTABLE.has(f.dataType)
  )
}

function columnsOf(project) {
  const names = boardFields(project).map((f) => f.name)
  return [...FIRST.filter((n) => names.includes(n)), ...names.filter((n) => !FIRST.includes(n))]
}

function sortKey(item) {
  return `${item.fields.Target ?? "9999"} ${item.fields.Start ?? "9999"} ${String(item.number ?? 0).padStart(6, "0")}`
}

function clip(s, n) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s
}

function table(rows) {
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)))
  return rows
    .map((r) => r.map((cell, i) => (i === r.length - 1 ? cell : cell.padEnd(widths[i]))).join("  "))
    .join("\n")
}

/** Drafts and items of other repositories are private to the board: counted, never printed. */
export function isPublic(item, repo) {
  return (item.type === "Issue" || item.type === "PullRequest") && item.repo === repo
}

export function renderList({ project, items, milestones, filters, args, today, repo }) {
  const hidden = items.filter((item) => !isPublic(item, repo)).length
  const publicItems = items.filter((item) => isPublic(item, repo))
  const shown = filterItems(publicItems, filters, today).sort((a, b) =>
    sortKey(a).localeCompare(sortKey(b))
  )
  const cols = columnsOf(project)
  const out = []
  out.push(
    `${project.title} · ${today} · ${shown.length} of ${publicItems.length} items · filter: ${args.length ? args.join(" ") : "open"}`
  )
  if (hidden) {
    out.push(`${hidden} draft or other-repository item${hidden === 1 ? "" : "s"} not shown`)
  }
  if (milestones.length) {
    out.push("", "Milestones (open)")
    out.push(
      table(
        milestones.map((m) => [
          `M${m.number}`,
          m.dueOn ? m.dueOn.slice(0, 10) : "-",
          `${m.openIssues.totalCount} open / ${m.closedIssues.totalCount} closed`,
          m.title,
        ])
      )
    )
  }
  out.push("", "Items")
  if (!shown.length) {
    out.push("(none)")
  } else {
    const head = ["#", "M", ...cols, "Title"]
    const rows = shown.map((item) => {
      const id = `#${item.number}${item.type === "PullRequest" ? " PR" : ""}${item.state === "OPEN" ? "" : " (closed)"}`
      return [
        id,
        item.milestone ? `M${item.milestone.number}` : "-",
        ...cols.map((c) => item.fields[c] ?? "-"),
        clip(item.title, 70),
      ]
    })
    out.push(table([head, ...rows]))
  }
  return out.join("\n")
}

export async function getMilestones(gql, repo) {
  const [owner, name] = repo.split("/")
  const data = await gql(
    `query($owner: String!, $name: String!) {
      repository(owner: $owner, name: $name) {
        milestones(first: 50, states: OPEN, orderBy: { field: DUE_DATE, direction: ASC }) {
          nodes { number title dueOn openIssues: issues(states: OPEN) { totalCount } closedIssues: issues(states: CLOSED) { totalCount } }
        }
      }
    }`,
    { owner, name }
  )
  return data.repository.milestones.nodes
}

/** `Field=value` pairs; an empty value clears the field. */
export function parseAssignments(args) {
  return args.map((arg) => {
    const i = arg.indexOf("=")
    if (i < 1) throw new Error(`Not an assignment: "${arg}". Use Field=value, e.g. Horizon=now`)
    return { name: arg.slice(0, i).trim(), value: arg.slice(i + 1).trim() }
  })
}

/** Resolves one assignment against the board's fields into the value GraphQL takes. */
export function resolveValue(project, { name, value }) {
  const field = project.fields.nodes.find((f) => f.name?.toLowerCase() === name.toLowerCase())
  const known = boardFields(project).map((f) => f.name)
  if (!field) throw new Error(`No field "${name}" on the board. Fields: ${known.join(", ")}`)
  if (BUILTIN.has(field.name)) {
    throw new Error(`"${field.name}" is not a board field; set it on the issue with the REST API`)
  }
  if (!SETTABLE.has(field.dataType)) throw new Error(`${field.name} is set by GitHub, not here`)
  if (value === "") return { field, clear: true }
  switch (field.dataType) {
    case "SINGLE_SELECT": {
      const option = field.options.find((o) => o.name.toLowerCase() === value.toLowerCase())
      if (!option) {
        throw new Error(
          `"${value}" is not an option of ${field.name}: ${field.options.map((o) => o.name).join(", ")}`
        )
      }
      return { field, value: { singleSelectOptionId: option.id }, shown: option.name }
    }
    case "DATE":
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
        throw new Error(`${field.name} takes a date, YYYY-MM-DD, not "${value}"`)
      }
      return { field, value: { date: value }, shown: value }
    case "NUMBER":
      if (!/^-?\d+(\.\d+)?$/.test(value))
        throw new Error(`${field.name} takes a number, not "${value}"`)
      return { field, value: { number: Number(value) }, shown: value }
    case "TEXT":
      return { field, value: { text: value }, shown: value }
    case "ITERATION": {
      const it = field.configuration.iterations.find(
        (i) => i.title.toLowerCase() === value.toLowerCase()
      )
      if (!it) throw new Error(`"${value}" is not an iteration of ${field.name}`)
      return { field, value: { iterationId: it.id }, shown: it.title }
    }
    default:
      throw new Error(`${field.name} (${field.dataType}) cannot be set here`)
  }
}

export async function setFields(gql, { project, repo, number, assignments }) {
  // Validate every assignment before changing anything.
  const resolved = assignments.map((a) => resolveValue(project, a))
  const [owner, name] = repo.split("/")
  const data = await gql(
    `query($owner: String!, $name: String!, $number: Int!) {
      repository(owner: $owner, name: $name) {
        issueOrPullRequest(number: $number) {
          __typename
          ... on Issue { id title projectItems(first: 20) { nodes { id project { id } } } }
          ... on PullRequest { id title projectItems(first: 20) { nodes { id project { id } } } }
        }
      }
    }`,
    { owner, name, number }
  )
  const content = data.repository.issueOrPullRequest
  if (!content) throw new Error(`No issue or pull request #${number} in ${repo}`)
  const log = []
  let itemId = content.projectItems.nodes.find((n) => n.project.id === project.id)?.id
  if (!itemId) {
    const added = await gql(
      `mutation($project: ID!, $content: ID!) {
        addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { item { id } }
      }`,
      { project: project.id, content: content.id }
    )
    itemId = added.addProjectV2ItemById.item.id
    log.push(`#${number} added to the board`)
  }
  for (const r of resolved) {
    if (r.clear) {
      await gql(
        `mutation($project: ID!, $item: ID!, $field: ID!) {
          clearProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field }) { projectV2Item { id } }
        }`,
        { project: project.id, item: itemId, field: r.field.id }
      )
      log.push(`#${number} ${r.field.name} cleared`)
    } else {
      await gql(
        `mutation($project: ID!, $item: ID!, $field: ID!, $value: ProjectV2FieldValue!) {
          updateProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field, value: $value }) { projectV2Item { id } }
        }`,
        { project: project.id, item: itemId, field: r.field.id, value: r.value }
      )
      log.push(`#${number} ${r.field.name} = ${r.shown}`)
    }
  }
  return { title: content.title, log }
}

export function renderFields(project) {
  return boardFields(project)
    .map((f) => {
      const opts = f.options ?? f.configuration?.iterations?.map((i) => ({ name: i.title }))
      return `${f.name} (${f.dataType.toLowerCase()})${opts ? `: ${opts.map((o) => o.name).join(" | ")}` : ""}`
    })
    .join("\n")
}

/** Splits a single input string into words, keeping "quoted phrases" together. */
export function splitArgs(s) {
  return [...(s ?? "").matchAll(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)].map((m) =>
    m[0].replace(/"([^"]*)"|'([^']*)'/g, "$1$2")
  )
}

export async function main({
  env = process.env,
  argv = process.argv.slice(2),
  gql: injected,
} = {}) {
  const owner = env.BOARD_OWNER ?? "waether-the-strm"
  const number = Number(env.BOARD_NUMBER ?? 3)
  const repo = env.BOARD_REPO ?? env.GITHUB_REPOSITORY ?? "waether-the-strm/resume"
  const today = env.BOARD_TODAY ?? new Date().toISOString().slice(0, 10)
  const [command, ...args] = argv
  if (!injected && !env.PROJECTS_TOKEN) {
    throw new Error(
      "PROJECTS_TOKEN is not set: the secret of the environment `board` (see board.yml)"
    )
  }
  const gql = injected ?? makeGql(env.PROJECTS_TOKEN)
  const project = await getProject(gql, owner, number)

  if (command === "list") {
    const filters = parseFilters(args)
    const [items, milestones] = await Promise.all([
      getItems(gql, owner, number),
      getMilestones(gql, repo),
    ])
    return renderList({ project, items, milestones, filters, args, today, repo })
  }
  if (command === "fields") {
    return `${project.title}: fields\n${renderFields(project)}`
  }
  if (command === "set") {
    const [issue, ...rest] = args
    if (!/^#?\d+$/.test(issue ?? ""))
      throw new Error("set takes an issue number, then Field=value pairs")
    if (!rest.length) throw new Error("set needs at least one Field=value")
    const { title, log } = await setFields(gql, {
      project,
      repo,
      number: Number(issue.replace("#", "")),
      assignments: parseAssignments(rest),
    })
    return [`${project.title} · #${issue.replace("#", "")} ${title}`, ...log].join("\n")
  }
  throw new Error(`Unknown command "${command}". Use list, set or fields`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const text = await main({
      argv: [process.env.BOARD_COMMAND, ...splitArgs(process.env.BOARD_ARGS)],
    })
    // scripts/board.sh reads what is between the markers from the job's log.
    console.log(`----- board -----\n${text}\n----- end -----`)
    if (process.env.GITHUB_STEP_SUMMARY) {
      const { appendFileSync } = await import("node:fs")
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\`\`\`\n${text}\n\`\`\`\n`)
    }
  } catch (e) {
    console.log(`::error::${e.message}`)
    console.log(`----- board -----\nerror: ${e.message}\n----- end -----`)
    process.exit(1)
  }
}
