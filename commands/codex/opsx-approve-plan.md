# /prompts:opsx-approve-plan

Optional local acknowledgement only. It is not part of the normal solo-developer flow and does not represent multi-person approval.

```bash
npm run openspec:approve-plan -- --change <change-id> --by "<reviewer>" --confirm
```

Do not treat this optional acknowledgement as a prerequisite for `/prompts:opsx-apply`.
