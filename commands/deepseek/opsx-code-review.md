# OPSX Code Review with DeepSeek

Run a code review through a DeepSeek/OpenAI-compatible endpoint:

```bash
opsx-review code_review --change <change-id> --base main --runner deepseek --model deepseek-chat --lang zh --skills review-skills --strict
```

For a local OpenAI-compatible endpoint:

```bash
opsx-review code_review --change <change-id> --base main --runner local-deepseek --api-base http://localhost:11434/v1 --model deepseek-r1:7b --strict
```
