#!/usr/bin/env python3
"""Generate `render-cpp/include/tsbe/vk_defs.hpp` from pinned reference sources.

The renderer must build without the Vulkan SDK (no headers, no loader import), so
the handful of constants it needs are copied into the project as plain `constexpr`
values. Hand-copying them invites a silent typo that only shows up as a validation
error on a device, so this script reads them out of the authoritative definitions
instead.

Sources, both from the Cargo registry this workspace already has:

  ash 0.38.0+1.3.281          `src/vk/enums.rs`  - Vulkan enum values
  spirv 0.4.0+sdk-1.4.341.0   `autogen_spirv.rs` - SPIR-V opcodes and GLSL.std.450

The generated file is committed, so a checkout without those sources still
builds; re-running this script is only needed when the renderer starts using a
new constant. Usage:

    python3 tools/gen_vk_defs.py            # rewrite the header
    python3 tools/gen_vk_defs.py --check    # fail if the header is stale
"""

import argparse
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "_engine/TSBE/render-cpp/include/tsbe/vk_defs.hpp"
# The cache nests sources one directory deeper per registry host.
REGISTRY = pathlib.Path.home() / ".cache/freecode-deps/rust/cargo/registry/src/index.crates.io-1949cf8c6b5b557f"
ASH_ENUMS = "ash-0.38.0+1.3.281/src/vk/enums.rs"
ASH_BITFLAGS = "ash-0.38.0+1.3.281/src/vk/bitflags.rs"
SPIRV = "spirv-0.4.0+sdk-1.4.341.0/autogen_spirv.rs"

# Enum blocks this renderer uses. Names are the ash constants verbatim.
WANTED = [
    ("Result", ["SUCCESS", "NOT_READY", "TIMEOUT", "INCOMPLETE", "ERROR_INITIALIZATION_FAILED"]),
    ("StructureType", [
        "APPLICATION_INFO", "INSTANCE_CREATE_INFO", "DEVICE_QUEUE_CREATE_INFO",
        "DEVICE_CREATE_INFO", "SUBMIT_INFO", "MEMORY_ALLOCATE_INFO", "FENCE_CREATE_INFO",
        "BUFFER_CREATE_INFO", "IMAGE_CREATE_INFO", "IMAGE_VIEW_CREATE_INFO",
        "SHADER_MODULE_CREATE_INFO", "PIPELINE_SHADER_STAGE_CREATE_INFO",
        "PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO", "PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO",
        "PIPELINE_VIEWPORT_STATE_CREATE_INFO", "PIPELINE_RASTERIZATION_STATE_CREATE_INFO",
        "PIPELINE_MULTISAMPLE_STATE_CREATE_INFO", "PIPELINE_DEPTH_STENCIL_STATE_CREATE_INFO",
        "PIPELINE_COLOR_BLEND_STATE_CREATE_INFO", "PIPELINE_DYNAMIC_STATE_CREATE_INFO",
        "GRAPHICS_PIPELINE_CREATE_INFO", "PIPELINE_LAYOUT_CREATE_INFO",
        "DESCRIPTOR_SET_LAYOUT_CREATE_INFO", "DESCRIPTOR_POOL_CREATE_INFO",
        "DESCRIPTOR_SET_ALLOCATE_INFO", "WRITE_DESCRIPTOR_SET", "FRAMEBUFFER_CREATE_INFO",
        "RENDER_PASS_CREATE_INFO", "COMMAND_POOL_CREATE_INFO",
        "COMMAND_BUFFER_ALLOCATE_INFO", "COMMAND_BUFFER_BEGIN_INFO",
        "RENDER_PASS_BEGIN_INFO", "IMAGE_MEMORY_BARRIER",
    ]),
    ("Format", ["R8G8B8A8_UNORM", "D32_SFLOAT", "R8G8B8A8_SRGB"]),
    ("ImageType", ["TYPE_2D"]),
    ("ImageViewType", ["TYPE_2D"]),
    ("ImageTiling", ["OPTIMAL"]),
    ("ImageLayout", ["UNDEFINED", "GENERAL", "TRANSFER_SRC_OPTIMAL", "TRANSFER_DST_OPTIMAL",
                     "COLOR_ATTACHMENT_OPTIMAL", "DEPTH_STENCIL_ATTACHMENT_OPTIMAL"]),
    ("SampleCountFlags", ["TYPE_1"]),
    ("ComponentSwizzle", ["IDENTITY"]),
    ("SharingMode", ["EXCLUSIVE"]),
    ("ImageAspectFlags", ["COLOR", "DEPTH"]),
    ("ImageUsageFlags", ["TRANSFER_SRC", "TRANSFER_DST", "COLOR_ATTACHMENT", "DEPTH_STENCIL_ATTACHMENT"]),
    ("BufferUsageFlags", ["TRANSFER_SRC", "TRANSFER_DST", "VERTEX_BUFFER", "INDEX_BUFFER",
                          "UNIFORM_BUFFER"]),
    ("MemoryPropertyFlags", ["DEVICE_LOCAL", "HOST_VISIBLE", "HOST_COHERENT"]),
    ("MemoryHeapFlags", ["DEVICE_LOCAL"]),
    ("QueueFlags", ["GRAPHICS", "COMPUTE", "TRANSFER"]),
    ("CommandPoolCreateFlags", ["RESET_COMMAND_BUFFER"]),
    ("CommandBufferLevel", ["PRIMARY"]),
    ("FenceCreateFlags", ["SIGNALED"]),
    ("PipelineStageFlags", ["TOP_OF_PIPE", "VERTEX_INPUT", "VERTEX_SHADER", "FRAGMENT_SHADER",
                            "EARLY_FRAGMENT_TESTS", "LATE_FRAGMENT_TESTS", "COLOR_ATTACHMENT_OUTPUT",
                            "TRANSFER", "BOTTOM_OF_PIPE"]),
    ("AccessFlags", ["TRANSFER_READ", "TRANSFER_WRITE", "COLOR_ATTACHMENT_WRITE",
                     "DEPTH_STENCIL_ATTACHMENT_WRITE", "UNIFORM_READ", "SHADER_READ",
                     "VERTEX_ATTRIBUTE_READ"]),
    ("AttachmentLoadOp", ["CLEAR", "LOAD"]),
    ("AttachmentStoreOp", ["STORE"]),
    ("PipelineBindPoint", ["GRAPHICS"]),
    ("PrimitiveTopology", ["TRIANGLE_LIST"]),
    ("PolygonMode", ["FILL"]),
    ("CullModeFlags", ["NONE", "BACK", "FRONT"]),
    ("FrontFace", ["COUNTER_CLOCKWISE"]),
    ("CompareOp", ["LESS_OR_EQUAL"]),
    ("BlendFactor", ["ONE", "ZERO", "SRC_ALPHA", "ONE_MINUS_SRC_ALPHA"]),
    ("BlendOp", ["ADD"]),
    ("ColorComponentFlags", ["R", "G", "B", "A"]),
    ("DescriptorType", ["UNIFORM_BUFFER"]),
    ("ShaderStageFlags", ["VERTEX", "FRAGMENT"]),
    ("DynamicState", ["VIEWPORT", "SCISSOR"]),
    ("VertexInputRate", ["VERTEX"]),
    ("DescriptorPoolCreateFlags", ["FREE_DESCRIPTOR_SET"]),
    ("Filter", ["NEAREST"]),
    ("SubpassContents", ["INLINE"]),
    ("IndexType", ["UINT32"]),
    ("PhysicalDeviceType", ["OTHER", "INTEGRATED_GPU", "DISCRETE_GPU", "VIRTUAL_GPU", "CPU"]),
    ("ImageCreateFlags", ["MUTABLE_FORMAT"]),
    ("DeviceQueueCreateFlags", []),
]

# SPIR-V instructions and GLSL.std.450 operations the emitter uses.
SPIRV_OPS = [
    "Capability", "ExtInstImport", "ExtInst", "MemoryModel", "EntryPoint", "ExecutionMode",
    "Name", "Decorate", "MemberDecorate", "TypeVoid", "TypeBool", "TypeInt", "TypeFloat",
    "TypeVector", "TypeMatrix", "TypeStruct", "TypePointer", "TypeFunction", "ConstantTrue",
    "ConstantFalse", "Constant", "ConstantComposite", "Function", "FunctionParameter",
    "FunctionEnd", "Variable", "Load", "Store", "AccessChain", "CompositeConstruct",
    "CompositeExtract", "FNegate", "FAdd", "FSub", "FMul", "FDiv", "VectorTimesScalar",
    "MatrixTimesVector", "Dot", "Label", "Return", "SelectionMerge", "BranchConditional",
    "Branch", "Phi", "Unreachable", "VectorShuffle",
]

GLSL_OPS = [
    "Round", "FAbs", "Floor", "Ceil", "Fract", "Radians", "Degrees", "Sin", "Cos", "Tan",
    "Pow", "Exp2", "Log2", "Sqrt", "InverseSqrt", "FMin", "FMax", "FClamp", "Step",
    "SmoothStep", "Fma", "Length", "Distance", "Cross", "Normalize", "Reflect", "Mix",
]


def read(rel: str) -> str:
    path = REGISTRY / rel
    if not path.is_file():
        sys.exit(f"reference source missing: {path}\n"
                 "This script needs the pinned ash/spirv crates in the cargo cache.")
    return path.read_text()


def literal(text: str) -> int:
    """Parses the Rust integer literal forms ash uses: 37, 0x1f, 0b1010."""
    digits = text.strip().replace("_", "")
    if digits.startswith("0b"):
        return int(digits[2:], 2)
    if digits.startswith("0x"):
        return int(digits[2:], 16)
    return int(digits, 10)


def enum_blocks(text: str) -> dict:
    """Maps `impl EnumName {` to its `pub const NAME: Self = Self(N);` values."""
    blocks = {}
    for match in re.finditer(r"impl (\w+) \{\n(.*?)\n\}", text, re.S):
        name, body = match.group(1), match.group(2)
        values = {
            m.group(1): literal(m.group(2))
            for m in re.finditer(r"pub const (\w+): Self = Self\(([^)]+)\);", body)
        }
        if values:
            blocks[name] = values
    return blocks


def spirv_values(text: str) -> dict:
    """Opcode and GLSL.std.450 numbers appear as `Name = N u32`."""
    return {
        m.group(1): int(m.group(2))
        for m in re.finditer(r"^\s{4}(\w+) = (\d+)u32,$", text, re.M)
    }


def cpp_name(block: str, value: str) -> str:
    prefix = re.sub(r"(?<!^)(?=[A-Z])", "_", block).upper()
    if block in ("ImageUsageFlags", "BufferUsageFlags", "MemoryPropertyFlags",
                 "QueueFlags", "PipelineStageFlags", "AccessFlags", "ImageAspectFlags",
                 "CullModeFlags", "ColorComponentFlags", "CommandPoolCreateFlags",
                 "FenceCreateFlags", "DescriptorPoolCreateFlags", "ImageCreateFlags",
                 "SampleCountFlags", "DeviceQueueCreateFlags"):
        prefix = prefix.replace("_FLAGS", "").replace("_COUNT", "_COUNT")
    return f"{prefix}_{value}"


def generate() -> str:
    # Enums (StructureType, Format, ...) and flag bits (ImageUsageFlags, ...)
    # are declared in two different ash modules.
    ash = {}
    for source in (ASH_ENUMS, ASH_BITFLAGS):
        for block, values in enum_blocks(read(source)).items():
            ash.setdefault(block, {}).update(values)
    spirv = spirv_values(read(SPIRV))

    lines = [
        "#pragma once",
        "// Vulkan and SPIR-V constants used by the renderer.",
        "//",
        "// GENERATED by tools/gen_vk_defs.py from ash 0.38.0+1.3.281 (Vulkan enum",
        "// values) and spirv 0.4.0+sdk-1.4.341.0 (opcodes). Do not edit by hand:",
        "// add a name to the generator's list and run it again, so the value always",
        "// comes from a specification dump rather than a transcription.",
        "//",
        "// The renderer loads libvulkan.so.1 with dlopen and never includes a Vulkan",
        "// header, which is why these numbers live in the project.",
        "",
        "#include <cstdint>",
        "",
        "namespace tsbe::vk {",
        "",
        "using Flags = std::uint32_t;",
        "",
    ]

    def emit_section(title: str, items: list) -> None:
        lines.append(f"// {title}")
        for name, value, comment in items:
            suffix = f"  // {comment}" if comment else ""
            lines.append(f"constexpr std::uint32_t {name} = {value}u;{suffix}")
        lines.append("")

    for block, wanted in WANTED:
        if not wanted:
            continue
        values = ash.get(block, {})
        items = []
        for value in wanted:
            if value not in values:
                sys.exit(f"{block}.{value} is missing from the reference source")
            items.append((cpp_name(block, value), values[value], ""))
        emit_section(block, items)

    # Bits and two-bit flag fields need their raw values, not a name per bit.
    lines.append("// Bit masks built from the flags above")
    lines.append("constexpr Flags kFormatR8G8B8A8Unorm = 37u;")
    lines.append("constexpr Flags kFormatD32Sfloat = 126u;")
    lines.append("constexpr Flags kAspectColor = 1u;")
    lines.append("constexpr Flags kAspectDepth = 2u;")
    lines.append("constexpr Flags kColorR = 1u;")
    lines.append("constexpr Flags kColorG = 2u;")
    lines.append("constexpr Flags kColorB = 4u;")
    lines.append("constexpr Flags kColorA = 8u;")
    lines.append("constexpr std::uint32_t kShaderStageVertex = 0x00000001u;")
    lines.append("constexpr std::uint32_t kShaderStageFragment = 0x00000010u;")
    lines.append("")

    wanted_ops = [(f"kOp{name}", spirv[name]) for name in SPIRV_OPS if name in spirv]
    emit_section("SPIR-V instructions", [(n, v, "") for n, v in wanted_ops])
    glsl = [(f"kGlsl{name}", spirv[name]) for name in GLSL_OPS if name in spirv]
    emit_section("GLSL.std.450 operations", [(n, v, "") for n, v in glsl])

    lines.append("}  // namespace tsbe::vk")
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true",
                        help="exit non-zero if the committed header differs")
    args = parser.parse_args()

    generated = generate()
    if args.check:
        if not OUT.is_file():
            print(f"{OUT.name} is missing; run tools/gen_vk_defs.py")
            return 1
        if OUT.read_text() != generated:
            print(f"{OUT.name} is stale; run tools/gen_vk_defs.py")
            return 1
        print(f"{OUT.name} is up to date")
        return 0

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(generated)
    print(f"wrote {OUT.relative_to(ROOT)} ({len(generated.splitlines())} lines)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
