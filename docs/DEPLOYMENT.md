# Deployment

Use `docker compose up --build` from the repository. The service publishes on host loopback by default. It runs as the Node user, mounts a bounded temporary filesystem and has CPU, memory and process limits. No WhatsApp credential volume is used. Building the image locally and distributing an image to others have separate review requirements. See [License audit](LICENSE-AUDIT.md).

For a private EC2 deployment, allow ingress to a TLS reverse proxy and keep the application port private. Adapt the provided Nginx example, set an HTTPS `PUBLIC_ORIGIN` and use `TRUST_PROXY=true` behind exactly one trusted proxy that sets the forwarded headers. Disable proxy access logs for sensitive API paths. Keep pairing disabled for publicly reachable deployments. For a private instance, use authentication at the proxy or network layer before enabling the WhatsApp features.

If CloudFront serves static assets, route the application and API through the same hostname. Forward cookies and the CSRF and Origin headers for API requests. Disable caching for API and event paths, and check streaming and request limits. This topology is documented for deployment planning and has not been tested remotely.
