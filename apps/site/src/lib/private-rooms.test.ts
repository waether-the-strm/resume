import assert from "node:assert/strict"
import { test } from "node:test"
import {
  FOOT,
  GROUPS,
  ROOMS,
  crumbs,
  refLinks,
  roomHref,
  roomsInGroup,
  type Room,
} from "./private-rooms.ts"

/** The room at a path, ignoring a room's `#anchor`: a test's way to name a room (no page needs
 *  it, #508). */
function roomByPath(pathname: string): Room | undefined {
  const bare = pathname.length > 1 && !pathname.endsWith("/") ? `${pathname}/` : pathname
  return ROOMS.find((room) => room.path.split("#")[0] === bare)
}

test("room ids and paths are unique", () => {
  assert.equal(new Set(ROOMS.map((r) => r.id)).size, ROOMS.length)
  assert.equal(new Set(ROOMS.map((r) => r.path)).size, ROOMS.length)
  assert.equal(new Set(FOOT.map((r) => r.id)).size, FOOT.length)
})

test("every group has a room, and every room's group exists", () => {
  for (const group of GROUPS) assert.ok(roomsInGroup(group.id).length > 0, group.id)
  for (const room of ROOMS) {
    if (room.group)
      assert.ok(
        GROUPS.some((g) => g.id === room.group),
        room.id
      )
  }
})

test("a room that is not live says where it is tracked; every room has one sentence", () => {
  for (const room of ROOMS) {
    assert.ok(room.line.length > 0 && !room.line.includes("\n"), room.id)
    if (room.status !== "live") assert.ok(room.ref, room.id)
  }
  for (const item of FOOT) assert.ok(item.ref && item.status === "planned", item.id)
})

test("a room is found by its path, with or without the slash, ignoring anchors", () => {
  assert.equal(roomByPath("/_/")?.id, "overview")
  assert.equal(roomByPath("/_/feedback")?.id, "notes")
  assert.equal(roomByPath("/_/feedback/")?.id, "notes")
  assert.equal(roomByPath("/_/usage/")?.id, "usage")
  assert.equal(roomByPath("/_/nothing/"), undefined)
})

test("crumbs are Private, the group if there is one, the room", () => {
  assert.deepEqual(crumbs(roomByPath("/_/")!), ["Private", "Overview"])
  assert.deepEqual(crumbs(roomByPath("/_/feedback/")!), ["Private", "Testing", "Notes"])
  assert.deepEqual(crumbs(roomByPath("/ui/")!), ["Private", "Making", "Design system"])
})

test("a built page gets the stage's prefix; a Worker page does not", () => {
  assert.equal(roomHref(roomByPath("/lab/")!, "/_"), "/_/lab/")
  assert.equal(roomHref(roomByPath("/lab/")!, ""), "/lab/")
  assert.equal(roomHref(roomByPath("/_/usage/")!, "/_"), "/_/usage/")
})

test("a reference is split, and an issue is a link", () => {
  assert.deepEqual(refLinks("ADR 0023, #487"), [
    { text: "ADR 0023", url: null },
    { text: "#487", url: "https://github.com/waether-the-strm/resume/issues/487" },
  ])
  assert.equal(refLinks("milestone 6")[0]?.url, null)
})

test("the invitations and the board are rooms with a path of their own, not anchors", () => {
  assert.equal(roomByPath("/_/feedback/invites/")?.id, "invitations")
  assert.equal(roomByPath("/_/game/board/")?.id, "board")
  assert.equal(roomByPath("/_/feedback/")?.id, "notes")
})
