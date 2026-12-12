# PadhAI — Live Handwritten Teaching

## Objective

Enable PadhAI to explain concepts through real-time handwritten illustrations, replicating the experience of a teacher drawing on a board.

## Planned Experience

- Automatically generate visual explanations when relevant to a student's question.
- Draw diagrams progressively using a visible animated pen.
- Support multicolour handwritten labels, equations and annotations.
- Visualize trees, recursion, graphs, algorithms and scientific concepts.
- Extend or correct existing diagrams during follow-up conversations.
- Synchronize drawing with spoken explanations.
- Support light and dark themes.

## Technical Approach

- Reuse existing visualization and tracing engines.
- Generate structured drawing instructions through the AI tutor.
- Validate instructions before rendering.
- Render animated strokes using SVG or Canvas.
- Integrate explanations directly into the existing conversational interface.
- Avoid paid image-generation APIs and additional infrastructure costs.

## Acceptance Criteria

- Drawings appear automatically when educationally useful.
- A visible pen progressively draws strokes and handwritten labels.
- Students can pause, resume and replay explanations.
- Invalid drawing instructions do not interrupt normal tutoring.
- No separate whiteboard mode or predefined lessons are required.

## Current Status

Design planned. Implementation and integration are pending.

The hosted AI tutor remains under protected beta testing. Public release is pending reliability and quota verification.
