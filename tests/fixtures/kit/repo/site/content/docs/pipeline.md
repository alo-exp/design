---
title: The pipeline
summary: How the pipeline moves a job from the queue to the report.
order: 20
keywords: [pipeline, queue, stages, report]
group: Architecture
---

The pipeline runs three stages. See the [benchmark study](research/benchmark-study.md) and
the [paper](https://example.org/paper), or the
[source notes](https://github.com/alo-exp/sample/blob/main/src/README.md).
Jump to [the first example](#example) on this page.

## How the stages work

Raw markup is shown, never run: <script>alert(1)</script> and <b>bold</b>.

Prose may mention fetch(url) and https://example.org/plain without the index reaching the network.

### Example

| Stage | Input | Notes |
| --- | --- | --- |
| 0 | Queue | The floor for small jobs |
| 1 | Batch | One step up |

## Inputs & outputs

```html
<div class="x">SECRETCODETOKEN</div>
```

### Example

The second example shares its heading text with the first.
