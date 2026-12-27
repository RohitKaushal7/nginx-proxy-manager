# The official image with this interface in the place of its own. Everything else stays as it is, so going back is only
# a matter of using the official image again.
#
#   APP_VERSION=1.0.0 yarn build
#   docker build --build-arg NPM_VERSION=2.17.1 -t nginx-proxy-manager-ui:2.17.1-ui.1.0.0 .
#
# A new release of NPM only needs this built again on top of it.
ARG NPM_VERSION=2.17.1
FROM jc21/nginx-proxy-manager:${NPM_VERSION}

RUN rm -rf /app/frontend
COPY dist /app/frontend
