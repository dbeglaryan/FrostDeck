import { performance } from 'node:perf_hooks'

function buildWorkflow(nodeCount) {
  const nodes = Array.from({ length: nodeCount }, (_, index) => ({
    id: `node-${index}`,
    label: `Node ${index}`,
  }))

  return {
    nodes,
    lookup: new Map(nodes.map((node) => [node.id, node])),
  }
}

function measure(label, fn, iterations = 1) {
  const start = performance.now()
  for (let i = 0; i < iterations; i += 1) {
    fn()
  }
  const durationMs = performance.now() - start
  console.log(`${label}: ${durationMs.toFixed(2)}ms`)
  return durationMs
}

function benchmarkNodeLookup() {
  const workflow = buildWorkflow(10_000)
  const targetIds = workflow.nodes.map((node) => node.id)

  measure('array-find lookup (10 runs)', () => {
    for (const id of targetIds) {
      workflow.nodes.find((node) => node.id === id)
    }
  }, 10)

  measure('map lookup (10 runs)', () => {
    for (const id of targetIds) {
      workflow.lookup.get(id)
    }
  }, 10)
}

function buildWebhookFixtures(routeCount) {
  const workflows = Array.from({ length: routeCount }, (_, index) => ({
    id: `wf-${index}`,
    nodes: [
      {
        type: 'webhook-trigger',
        config: { path: `/hook/${index}` },
      },
    ],
  }))

  const routeIndex = new Map(
    workflows.map((workflow, index) => [`/hook/${index}`, workflow]),
  )

  return { workflows, routeIndex }
}

function benchmarkWebhookLookup() {
  const { workflows, routeIndex } = buildWebhookFixtures(5_000)
  const targetPaths = workflows.map((_, index) => `/hook/${index}`)

  measure('scan-all workflows (25 runs)', () => {
    for (const targetPath of targetPaths) {
      workflows.find((workflow) =>
        workflow.nodes.some(
          (node) => node.type === 'webhook-trigger' && node.config.path === targetPath,
        ),
      )
    }
  }, 25)

  measure('indexed webhook lookup (25 runs)', () => {
    for (const targetPath of targetPaths) {
      routeIndex.get(targetPath)
    }
  }, 25)
}

console.log('FrostDeck hot path benchmark')
benchmarkNodeLookup()
benchmarkWebhookLookup()
