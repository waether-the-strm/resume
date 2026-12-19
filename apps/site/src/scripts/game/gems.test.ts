import { test } from "node:test"
import assert from "node:assert/strict"
import { SOFTWARE } from "./gems.ts"

// Renderer strings as browsers report them (WEBGL_debug_renderer_info).
test("a software GPU keeps the CSS blocks; a real one gets the stones", () => {
  for (const soft of [
    "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
    "llvmpipe (LLVM 15.0.7, 256 bits)",
    "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "Mesa softpipe",
  ])
    assert.ok(SOFTWARE.test(soft), soft)
  for (const real of [
    "ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)",
    "ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "Adreno (TM) 740",
    "Mali-G715",
    "Apple GPU",
  ])
    assert.ok(!SOFTWARE.test(real), real)
})
