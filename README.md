# Nginx Proxy Manager, with another interface

Nginx Proxy Manager with another interface: your hosts as a map of who can reach them. Only the interface is different.
The proxy, the certificates, the database and the API are those of the official image.

> [!NOTE]
> This is an unofficial build. It isn't made or supported by the Nginx Proxy Manager project, so please report
> problems with it [here](https://github.com/RohitKaushal7/nginx-proxy-manager/issues) and not there. The official version is at
> [NginxProxyManager/nginx-proxy-manager](https://github.com/NginxProxyManager/nginx-proxy-manager).

![The homepage: hosts grouped by who can reach them, seen from the internet](.github/images/hosts.webp)

<details>
<summary>More screenshots</summary>

![A host, as the steps a visit goes through](.github/images/host.webp)

![Access lists, with what visitors from each place get](.github/images/access.webp)

<img src=".github/images/phone.webp" width="320" alt="The homepage on a phone">

</details>

## What is different

- **Who gets in, at a glance.** Hosts are grouped by access list, and you can look at them from the internet, your local
  network, your tailnet or any address you gave a name.
- **A host as the path a visit takes**, from the address to your app. Each step says what it does, and you can try a visit
  before you save.
- **Access lists you can read.** Every list shows what visitors from each place get. Hosts can ask for the login with a
  page that password managers fill in, instead of the popup of the browser.
- **Your own pages** for a domain, without writing nginx config.
- **Logs of every host**, with filters, and who changed what in NPM.
- **Made for phones too**, light and dark, and you can add it to your home screen.

## Use it

Change the image in your `docker-compose.yml`. Your hosts, certificates and users stay, because they are in the volumes.

```yml
services:
  app:
    image: 'rohitkaushal7/nginx-proxy-manager:latest'
    restart: unless-stopped
    ports:
      - '80:80'
      - '81:81'
      - '443:443'
    volumes:
      - ./data:/data
      - ./letsencrypt:/etc/letsencrypt
```

```bash
docker compose pull
docker compose up -d
```

Make a copy of both folders first. Your sites are away for about half a minute.

**To go back**, turn off the login pages if you used them, and put `jc21/nginx-proxy-manager` back, in the same version of
NPM or a newer one.

**Good to know**

- Only for x86-64 (`amd64`) so far, not for ARM.
- The new texts are in English only.
- Used with SQLite so far. MySQL, MariaDB and Postgres haven't been tried with it.
- The first part of a version is that of NPM: `2.17.1-2` is NPM 2.17.1, and the number after the dash is ours. Don't switch from a newer
  NPM to an older one.

## Branches

`main` is this version. `develop` is a copy of the official one, and is merged into `main` when NPM has something new. The
interface is in [`frontend/`](frontend), and [`frontend/Dockerfile`](frontend/Dockerfile) puts it into the official image.

App icons are from [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons).

---

*From here on, this is the README of the official version.*

<p align="center">
	<img src="https://nginxproxymanager.com/github.png">
	<br><br>
	<img src="https://img.shields.io/badge/version-2.17.1-green.svg?style=for-the-badge">
	<a href="https://hub.docker.com/repository/docker/jc21/nginx-proxy-manager">
		<img src="https://img.shields.io/docker/stars/jc21/nginx-proxy-manager.svg?style=for-the-badge">
	</a>
	<a href="https://hub.docker.com/repository/docker/jc21/nginx-proxy-manager">
		<img src="https://img.shields.io/docker/pulls/jc21/nginx-proxy-manager.svg?style=for-the-badge">
	</a>
</p>

This project comes as a pre-built Docker image that enables you to easily forward to your websites
running at home or otherwise, including free SSL, without having to know too much about Nginx or Letsencrypt.

- [Quick Setup](#quick-setup)
- [Full Setup](https://nginxproxymanager.com/setup/)
- [Screenshots](https://nginxproxymanager.com/screenshots/)

## Project Goal

I created this project to fill a personal need to provide users with an easy way to accomplish reverse
proxying hosts with SSL termination, and it had to be so easy that a monkey could do it. This goal hasn't changed.
While there might be advanced options, they are optional, and the project should be as simple as possible
so that the barrier to entry here is low.

<a href="https://www.buymeacoffee.com/jc21" target="_blank"><img src="http://public.jc21.com/github/by-me-a-coffee.png" alt="Buy Me A Coffee" style="height: 51px !important;width: 217px !important;" ></a>


## Features

- Beautiful and Secure Admin Interface based on [Tabler](https://tabler.github.io/)
- Easily create forwarding domains, redirections, streams, and 404 hosts without knowing anything about Nginx
- Free SSL using Let's Encrypt or provide your own custom SSL certificates
- Access Lists and basic HTTP Authentication for your hosts
- Advanced Nginx configuration available for super users
- User management, permissions, and audit log

::: warning
`armv7` is no longer supported in version 2.14+. This is due to Nodejs dropping support for armhf. Please
use the `2.13.7` image tag if this applies to you.
:::

## Hosting your home network

I won't go into too much detail here, but here are the basics for someone new to this self-hosted world.

1. Your home router will have a Port Forwarding section somewhere. Log in and find it
2. Add port forwarding for ports 80 and 443 to the server hosting this project
3. Configure your domain name details to point to your home, either with a static ip or a service like
   - DuckDNS
   - [Amazon Route53](https://github.com/jc21/route53-ddns)
   - [Cloudflare](https://github.com/jc21/cloudflare-ddns)
4. Use the Nginx Proxy Manager as your gateway to forward to your other web-based services

## Quick Setup

1. [Install Docker](https://docs.docker.com/install/)
2. Create a docker-compose.yml file similar to this:

```yml
services:
  app:
    image: 'docker.io/jc21/nginx-proxy-manager:latest'
    restart: unless-stopped
    ports:
      - '80:80'
      - '81:81'
      - '443:443'
    volumes:
      - ./data:/data
      - ./letsencrypt:/etc/letsencrypt
```

This is the bare minimum configuration required. See the [documentation](https://nginxproxymanager.com/setup/) for more.

3. Bring up your stack by running

```bash
docker compose up -d
```

4. Log in to the Admin UI

When your docker container is running, connect to it on port `81` for the admin interface.
Sometimes this can take a little bit because of the entropy of keys.

[http://127.0.0.1:81](http://127.0.0.1:81)


## Contributing

All are welcome to create pull requests for this project, against the `develop` branch. Official releases are created from the `master` branch.

CI is used in this project. All PR's must pass before being considered. After passing,
docker builds for PR's are available on dockerhub for manual verifications.

Documentation within the `develop` branch is available for preview at
[https://develop.nginxproxymanager.com](https://develop.nginxproxymanager.com)


### Contributors

Special thanks to [all of our contributors](https://github.com/NginxProxyManager/nginx-proxy-manager/graphs/contributors).


## Getting Support

1. [Found a bug?](https://github.com/NginxProxyManager/nginx-proxy-manager/issues)
2. [Discussions](https://github.com/NginxProxyManager/nginx-proxy-manager/discussions)
3. [Reddit](https://reddit.com/r/nginxproxymanager)
