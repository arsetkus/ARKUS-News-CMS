# Draft preparation prompt

Use the article, metadata, verified sources, and illustration I select in this conversation. Ask for essential missing information, including the actual source review timestamp. Preserve the article's meaning, citations, image choice, and editorial notes.

Prepare a UTF-8 article.json file that follows the ARKUS version 1 import package. Use a stable chatgpt: external ID and a lowercase slug with hyphens. Keep the summary to one sentence and at most 160 characters. Include the origin, article body, category slug, tags, SEO, source URLs, verification timestamp with time zone, and illustration metadata. Keep the image as its own attachment and use its real filename. Reuse the same ID and slug when retrying. Do not invent facts, source URLs, verification, or attachment references.

When I ask you to send the package, call import_chatgpt_draft with the actual ChatGPT attachment references for article.json and the illustration. Report the returned outcome, draft ID, and editor link. If the call fails, show the error and provide the two attachments so I can upload them from Import ChatGPT Article.
