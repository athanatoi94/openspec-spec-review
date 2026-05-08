# OPSX Spec Review with DeepSeek

Run a spec review through a DeepSeek/OpenAI-compatible endpoint:

```bash
opsx-review spec_review --change <change-id> --runner deepseek --model deepseek-chat --lang zh --skills review-skills --strict
```

For a local OpenAI-compatible endpoint:

```bash
opsx-review spec_review --change <change-id> --runner local-deepseek --api-base http://localhost:11434/v1 --model deepseek-r1:7b --strict
```
