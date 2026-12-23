// node --test .github/board/board.test.mjs
import { test } from "node:test"
import assert from "node:assert/strict"
import { main, splitArgs, isCurrent } from "./board.mjs"

const field = (id, name, dataType, options) => ({ id, name, dataType, ...(options && { options }) })
const opt = (...names) => names.map((name) => ({ id: `o-${name}`, name }))
const project = {
  id: "P1",
  title: "strm.dev v2",
  fields: {
    nodes: [
      field("F0", "Title", "TITLE"),
      field("F1", "Status", "SINGLE_SELECT", opt("Todo", "In progress", "Done")),
      field("F2", "Who", "SINGLE_SELECT", opt("Delegate", "Lead", "Jan")),
      field("F3", "Horizon", "SINGLE_SELECT", opt("now", "next", "later")),
      field("F4", "Start", "DATE"),
      field("F5", "Target", "DATE"),
      field("F6", "Jan", "SINGLE_SELECT", opt("Decide", "Brief", "Write", "Verify")),
      field("F7", "Timebox", "NUMBER"),
      field("F8", "Milestone", "MILESTONE"),
      field("F9", "Created", "CREATED_AT"),
    ],
  },
}
const sv = (name, value) => ({
  __typename: "ProjectV2ItemFieldSingleSelectValue",
  name: value,
  field: { name },
})
const dv = (name, date) => ({ __typename: "ProjectV2ItemFieldDateValue", date, field: { name } })
const nv = (name, number) => ({
  __typename: "ProjectV2ItemFieldNumberValue",
  number,
  field: { name },
})
const issue = (number, title, state, milestone, values) => ({
  content: {
    __typename: "Issue",
    number,
    title,
    state,
    repository: { nameWithOwner: "waether-the-strm/resume" },
    milestone: milestone && { number: milestone, title: `M ${milestone}` },
  },
  fieldValues: {
    nodes: [
      { __typename: "ProjectV2ItemFieldTextValue", text: title, field: { name: "Title" } },
      ...values,
    ],
  },
})
const items = [
  issue(441, "Data: production apart", "OPEN", 4, [
    sv("Status", "Todo"),
    sv("Who", "Jan"),
    sv("Horizon", "now"),
    dv("Start", "2026-12-21"),
    dv("Target", "2027-01-08"),
    sv("Jan", "Decide"),
    nv("Timebox", 20),
  ]),
  issue(42, "Case studies", "OPEN", 5, [
    sv("Who", "Lead"),
    sv("Horizon", "later"),
    dv("Start", "2027-01-20"),
    dv("Target", "2027-02-12"),
  ]),
  issue(300, "Overdue thing", "OPEN", 3, [
    sv("Who", "Delegate"),
    sv("Horizon", "now"),
    dv("Target", "2026-12-18"),
  ]),
  issue(5, "Closed one", "CLOSED", 1, [dv("Target", "2026-11-20")]),
  {
    content: { __typename: "DraftIssue", title: "Secret draft" },
    fieldValues: { nodes: [sv("Horizon", "now"), dv("Target", "2026-12-22")] },
  },
  {
    content: {
      __typename: "Issue",
      number: 7,
      title: "Other repository issue",
      state: "OPEN",
      repository: { nameWithOwner: "waether-the-strm/elsewhere" },
      milestone: null,
    },
    fieldValues: { nodes: [sv("Horizon", "now"), dv("Target", "2026-12-22")] },
  },
]
const milestones = [
  {
    number: 4,
    title: "Premiere v2.1.0",
    dueOn: "2027-01-11T08:00:00Z",
    openIssues: { totalCount: 11 },
    closedIssues: { totalCount: 3 },
  },
]

function fakeGql(calls = []) {
  return async (query, variables) => {
    calls.push({ query, variables })
    if (query.includes("milestones(")) return { repository: { milestones: { nodes: milestones } } }
    if (query.includes("items(first")) {
      return { user: { projectV2: { items: { pageInfo: { hasNextPage: false }, nodes: items } } } }
    }
    if (query.includes("issueOrPullRequest")) {
      return {
        repository: {
          issueOrPullRequest: {
            __typename: "Issue",
            id: "I42",
            title: "Case studies",
            projectItems: { nodes: [] },
          },
        },
      }
    }
    if (query.includes("addProjectV2ItemById"))
      return { addProjectV2ItemById: { item: { id: "ITEM42" } } }
    if (query.includes("mutation")) return { ok: true }
    return { user: { projectV2: project } }
  }
}

const env = { BOARD_TODAY: "2026-12-20" }
const run = (argv, calls) => main({ env, argv, gql: fakeGql(calls) })

test("list: milestones, then open items by Target, no closed ones", async () => {
  const out = await run(["list"])
  console.log(out)
  assert.match(out, /M4 +2027-01-11 +11 open \/ 3 closed +Premiere v2.1.0/)
  assert.match(out, /^# +M +Status +Who +Horizon +Start +Target +Jan +Timebox +Title$/m)
  const rows = out
    .split("\n")
    .filter((l) => /^#\d/.test(l))
    .map((l) => l.split(" ")[0])
  assert.deepEqual(rows, ["#300", "#441", "#42"])
  assert.match(
    out,
    /#441 +M4 +Todo +Jan +now +2026-12-21 +2027-01-08 +Decide +20 +Data: production apart/
  )
})

test("list never prints a draft or another repository's item, only their count", async () => {
  for (const args of [[], ["horizon:now"], ["days:14"], ["closed"]]) {
    const out = await run(["list", ...args])
    assert.doesNotMatch(out, /Secret draft|Other repository issue|elsewhere|#7\b/)
    assert.match(out, /^2 draft or other-repository items not shown$/m)
  }
})

test("fields GitHub sets itself are neither columns nor settable", async () => {
  assert.doesNotMatch(await run(["list"]), /Created/)
  assert.doesNotMatch(await run(["fields"]), /Created/)
  await assert.rejects(run(["set", "42", "Created=2026-12-01"]), /set by GitHub/)
})

test("list days:14 keeps what is overdue or starts within 14 days", async () => {
  const out = await run(["list", "days:14"])
  assert.match(out, /2 of 4 items · filter: days:14/)
  assert.doesNotMatch(out, /#42 /)
})

test("list by field and milestone", async () => {
  assert.match(await run(["list", "who:jan"]), /1 of 4 items/)
  assert.match(await run(["list", "horizon:now", "milestone:3"]), /1 of 4 items[\s\S]*#300/)
  assert.match(await run(["list", "jan:-"]), /2 of 4 items/)
  assert.match(await run(["list", "closed"]), /#5 \(closed\)/)
})

test("isCurrent", () => {
  const f = (fields, state = "OPEN") => ({ fields, state })
  assert.equal(isCurrent(f({ Start: "2026-12-30", Target: "2027-01-30" }), "2026-12-20", 14), true)
  assert.equal(isCurrent(f({ Start: "2027-01-05" }), "2026-12-20", 14), false)
  assert.equal(isCurrent(f({ Target: "2026-12-01" }), "2026-12-20", 0), true)
  assert.equal(isCurrent(f({}), "2026-12-20", 365), false)
})

test("set adds a missing issue to the board, then sets each field", async () => {
  const calls = []
  const out = await run(
    ["set", "42", "Horizon=Now", "Target=2027-01-08", "Timebox=30", "Jan="],
    calls
  )
  assert.equal(
    out,
    [
      "strm.dev v2 · #42 Case studies",
      "#42 added to the board",
      "#42 Horizon = now",
      "#42 Target = 2027-01-08",
      "#42 Timebox = 30",
      "#42 Jan cleared",
    ].join("\n")
  )
  const values = calls
    .filter((c) => c.query.includes("updateProjectV2ItemFieldValue"))
    .map((c) => c.variables.value)
  assert.deepEqual(values, [
    { singleSelectOptionId: "o-now" },
    { date: "2027-01-08" },
    { number: 30 },
  ])
})

test("set refuses before changing anything when one value is wrong", async () => {
  const calls = []
  await assert.rejects(
    run(["set", "42", "Horizon=now", "Who=Bob"], calls),
    /"Bob" is not an option of Who: Delegate, Lead, Jan/
  )
  assert.equal(calls.filter((c) => c.query.includes("mutation")).length, 0)
  await assert.rejects(run(["set", "42", "Target=8 Jan"]), /takes a date/)
  await assert.rejects(run(["set", "42", "Priority=1"]), /No field "Priority"/)
  await assert.rejects(run(["set", "42", "Milestone=4"]), /not a board field/)
})

test("fields and argument splitting", async () => {
  assert.match(await run(["fields"]), /Horizon \(single_select\): now \| next \| later/)
  assert.deepEqual(splitArgs(`days:14 status:"In progress" 'who:Jan'`), [
    "days:14",
    "status:In progress",
    "who:Jan",
  ])
})
