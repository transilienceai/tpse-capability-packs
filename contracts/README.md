# Contract snapshot

This directory pins the TPSE plugin contract used to validate the incubating
packs without requiring the desktop application. TPSE remains the source of
truth; do not evolve this schema independently. Update `contract-source.json`
to an immutable TPSE commit and copy its published schema in the same change.

The current snapshot contains the proposed v1.1 features under the additive
`transilience.ai/plugin/v1` identifier. The first production pack release is
blocked on publishing and pinning the final v1.1 contract identifier.
