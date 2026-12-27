# The official image with this interface in the place of its own. Everything else stays as it is, so going back is only
# a matter of using the official image again.
#
# A version is that of NPM, a dash, and a number of our own that starts at 1 for each of them:
#
#   APP_VERSION=2.17.1-1 yarn build
#   docker build --build-arg NPM_VERSION=2.17.1 -t rohitkaushal7/nginx-proxy-manager:2.17.1-1 .
ARG NPM_VERSION=2.17.1
FROM jc21/nginx-proxy-manager:${NPM_VERSION}

RUN rm -rf /app/frontend
COPY dist /app/frontend
