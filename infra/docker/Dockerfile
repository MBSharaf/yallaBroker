# One image: the API, and the built website in its web root. Build from the repository root:
#   docker build -f infra/docker/Dockerfile -t yallabroker .

FROM node:24-alpine AS web
WORKDIR /src
COPY clients/ ./
RUN npm ci --no-audit --no-fund
RUN npm run build -w @yallabroker/web

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api
WORKDIR /src
COPY backend/ ./
RUN dotnet publish src/Platform.Api/Platform.Api.csproj --configuration Release --output /app /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
COPY --from=api /app ./
COPY --from=web /src/apps/web/dist ./wwwroot
ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "Platform.Api.dll"]
