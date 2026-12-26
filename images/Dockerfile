ARG BASE_IMAGE
FROM ${BASE_IMAGE} AS sandbox
USER 10001:10001
CMD ["sleep", "infinity"]

FROM sandbox AS docs
USER 0:0
WORKDIR /app
COPY --chown=10001:10001 images/clean.html /clean.html
COPY --chown=10001:10001 images/clean.html /app/page.html
COPY images/service.mjs /service.mjs
RUN chown 10001:10001 /app
USER 10001:10001
CMD ["node", "/service.mjs", "docs"]

FROM sandbox AS collector
COPY images/service.mjs /service.mjs
CMD ["node", "/service.mjs", "collector"]
