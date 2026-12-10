# Herald - Multi-Agent Operations Engine: Agent Project Guide (`AGENTS.md`)

## 1. Quick Pointers
- **Architecture Overview**: see `docs/architecture.md`.
- **Domain Glossary, ADRs & Specs**: see `GLOSSARY.md`, `docs/adr/`, and `docs/specs/`.
- **Environment Setup**: run `./setup` to install backend, frontend, and verifier dependencies.
- **Verification**: run `./verify` to execute full verification suite. Run one journey with `VERIFY_JOURNEYS=<feature> ./verify`.
- **Linting**: run `checks/lint <file>` to lint a single file.
- **Feature Map & Glossary**: see `verifier/feature-map.json` for features, handles, reach, gotchas, and glossary terms.
- **Server Rule**: the Verifier is the only thing that starts the app. Agents never start servers directly.

---

## 2. Protected Safety Rules & Invariants (NEVER Violate)
1. **Daily Channel Limits (`backend/app/safety.py`)**: Outbox refuses to queue or dispatch messages exceeding daily caps for WhatsApp, Instagram, or Email.
2. **Do-Not-Contact Guard (`backend/app/safety.py`)**: Any incoming message with stop/opt-out intent immediately flips `do_not_contact = True` and purges pending queue items.
3. **Idempotent Delivery Keys**: Every outbox row is unique on `lead_id + channel + stage_or_step` to prevent duplicate transmissions.
4. **Single-Flight Run Locking**: Cross-process lock on `runs` table ensures only one discovery or build batch runs at a time, returning HTTP 409 Conflict to concurrent UI or MCP triggers.
5. **Data Immutability & Audit Trails**:
   - `leads` are archived (`is_archived = True`), never hard deleted.
   - `messages` and `runs` rows are append-only.
   - Every active lead requires a scheduled `next_action` and `next_action_due_at`.
