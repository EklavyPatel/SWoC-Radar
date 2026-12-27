import type { Data, Issue } from "../../src/data";
export function fixture(count = 12): Data {
  const at = (h: number) => new Date(Date.now() - h * 3600000).toISOString();
  const repos = [
    "data-garden/leaf",
    "open-trail/orbit",
    "pixel-lab/canvas",
    "dev-kit/dock",
  ].map((full, id) => ({
    id,
    full,
    project: ["Leaf", "Orbit", "Canvas", "Dock"][id],
    url: "https://github.com/" + full,
    language: ["Python", "TypeScript", "JavaScript", "Rust"][id],
    description: [
      "Data tools for community gardens.",
      "A toolkit for building accessible web interfaces.",
      "Collaborative design tools for the browser.",
      "A portable development environment.",
    ][id],
    skills: [
      ["Python", "pandas"],
      ["TypeScript", "React"],
      ["JavaScript", "CSS"],
      ["Rust", "Docker"],
    ][id],
    stack: [],
    active: true,
    source: "demo",
    scanned: at(0.2),
  }));
  const issues: Issue[] = Array.from({ length: count }, (_, k) => {
    const repo = k % 4,
      number = 128 + k * 7,
      url = repos[repo].url + "/issues/" + number;
    const status = (
      [
        "LIKELY_AVAILABLE",
        "LIKELY_AVAILABLE",
        "INTEREST_SHOWN",
        "UNKNOWN",
        "ASSIGNED",
        "POSSIBLY_IN_PROGRESS",
        "BLOCKED",
        "LINKED_OPEN_PR",
      ] as const
    )[k % 8];
    const complete = status !== "UNKNOWN";
    return {
      id: 100 + k,
      repo,
      number,
      url,
      title:
        [
          "Handle missing values in CSV imports",
          "Add keyboard navigation to the project switcher",
          "Improve contrast in the dark theme",
          "Document the local Docker setup",
          "Add tests for empty datasets",
          "Fix the filter menu on small screens",
          "Update the component preview",
          "Support custom workspace folders",
        ][k % 8] + (k > 7 ? " · " + k : ""),
      description: [
        "Update the pandas importer to handle empty cells and add a regression test. Expected values should match the criteria in import.py.",
        "Let users move between projects with arrow keys and close the menu with Escape. Add tests for expected behavior.",
        "Fix hard-to-read text in secondary buttons and field hints.",
        "Write a setup guide with commands and troubleshooting steps.",
      ][repo],
      ...(k === 0
        ? {
            preview:
              "Update the pandas importer to handle empty cells and add a regression test. Expected values should match the criteria in import.py. Run pytest before submitting.",
            descriptionVersion: 3,
            truncated: false,
            description:
              "Update the pandas importer to handle empty cells and add a regression test. Expected values should match the criteria in `import.py`. Run `pytest` before submitting.\n\n```sh\npytest tests/test_import.py -k test_missing_values_in_the_input_file\n```",
          }
        : {}),
      created: at(k * 12 + 1),
      updated: at(k + 1),
      activity: at(k * 6 + 1),
      checked: at(0.2),
      verified: complete ? at(0.25) : null,
      complete,
      stale: false,
      competition: complete ? (status === "INTEREST_SHOWN" ? 1 : 0) : null,
      unassigned: k === 1 ? at(2) : null,
      labels: [k % 2 ? "feature" : "bug"],
      program: k % 3 === 2 ? [] : ["SWoC S7"],
      excluded: false,
      assignees: status === "ASSIGNED" ? ["demo-user"] : [],
      comments: k % 5,
      skills: repos[repo].skills,
      difficulty: k % 4 === 2 ? "Intermediate" : "Beginner",
      reason: "Labels · good first issue",
      status,
      confidence: complete ? "Moderate" : "Low",
      evidence: [
        {
          kind: "check",
          text:
            status === "LIKELY_AVAILABLE"
              ? "No active claim or open PR detected"
              : "Demonstration evidence",
          url,
          at: at(0.25),
        },
      ],
    };
  });
  const checked = issues.filter((i) => i.complete).length;
  return {
    id: "demo",
    version: 1,
    at: at(0.2),
    hours: 24,
    repos,
    issues,
    closed: {},
    coverage: {
      discovered: 4,
      scanned: 4,
      indexed: count,
      checked,
      pending: count - checked,
      failed: [],
      lastComplete: null,
      warning: "",
      requests: 0,
    },
  };
}

// Keep the legacy test fixture intact. These instructions are simulated.
export function demoFixture() {
  const data = fixture();
  for (const [i, mode] of (
    [
      "IDEAS_WELCOME",
      "DISCUSS_FIRST",
      "EXISTING_ISSUES_ONLY",
      "UNKNOWN",
    ] as const
  ).entries()) {
    const p = {
      ...data.repos[i],
      id: data.repos.length,
      project: ["Seed library", "Trail map", "Color lab", "Workbench"][i],
    };
    p.full = "demo/" + p.project.toLowerCase().replace(" ", "-");
    p.url = "https://github.com/" + p.full;
    p.description = "Demonstration project with no indexed issues.";
    if (mode !== "UNKNOWN")
      p.contribution = {
        id: p.id,
        full: p.full,
        mode,
        source: "Demo README",
        url: p.url + "#readme",
        excerpt: [
          "Suggest a new tool for gardeners.",
          "Discuss changes before opening an issue.",
          "Only work on assigned issues.",
        ][i],
        checked: data.at,
        expires: new Date(Date.now() + 86400000).toISOString(),
        rule: 1,
        confidence: "explicit",
      };
    data.repos.push(p);
  }
  data.coverage.discovered = data.coverage.scanned = data.repos.length;
  return data;
}
