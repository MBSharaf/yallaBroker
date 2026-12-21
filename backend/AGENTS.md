---
description: Mandatory ASP.NET Core Clean Code, Architecture, Security, and High-Performance rules for all backend C# code under backend/.
---

# Mandatory Backend Engineering Rules (`aspnet-core-clean-code`)

Every feature, refactor, endpoint, service, entity, DTO, validator, and EF Core query under `backend/` MUST strictly follow the permanent project skill at `.agents/skills/aspnet-core-clean-code/SKILL.md`.

## Always-On Enforcement Summary
1. **Thin Endpoints / Controllers:** Zero business logic and zero direct `DbContext` access inside endpoints or controllers. Delegate to application services behind interfaces.
2. **Strict DTO Isolation:** Never expose EF Core entities directly in API inputs/outputs; always use immutable `sealed record` DTOs and FluentValidation at the boundary.
3. **Async & CancellationToken Discipline:** Every I/O call must be `async`/`await` with `CancellationToken` forwarded end-to-end; zero `.Result`, `.Wait()`, `.GetAwaiter().GetResult()`, or `async void`.
4. **High-Performance EF Core Queries:** Always chain `.AsNoTracking()` on read-only queries, project directly with `.Select(...)`, cap/paginate list queries, avoid `N+1` queries inside loops, and keep SQL Server RLS & transactions short and leak-free.
5. **DI & Resource Hygiene:** Never instantiate `HttpClient` with `new` (always inject `IHttpClientFactory`), avoid captive dependencies, never swallow exceptions with empty `catch {}`, and keep `Program.cs` clean via extension methods.
6. **Pre-Delivery Checklist:** Before marking any backend task done, verify every item in `.agents/skills/aspnet-core-clean-code/SKILL.md` Section 5 and run `dotnet build` + `dotnet test` with 0 warnings and 0 failures.
