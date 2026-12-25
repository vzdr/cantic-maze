// The Dockerfile of a website in another language: what stands in front of it is put in there, only where that is certain, and is taken out again to the letter.

import { describe, expect, it } from "vitest";

import { instructionsOf, isIn, placedIn, renewedIn, takenOut } from "../src/dockerfile.js";
import type { Folder } from "../src/starts.js";

const NUMBER = `cs_${"ab".repeat(16)}`;
const BRINGS = "COPY --from=ghcr.io/vzdr/cantic-maze:1.2.3 /maze /maze\n";
/** A folder with files in it, some of them code. */
const beside = (files: Record<string, string> = {}, kind = "that runs in a container"): Folder => ({
    kind,
    read: (name) => files[name.replace(/^(?:\.\/|\/(?:app|rails)\/)/, "")] ?? null,
    code: () => Object.entries(files).map(([name, text]) => ({ name, text })),
});
const put = (text: string, around = beside(), target = "") => placedIn(text, NUMBER, "1.2.3", around, target);
/** The one line that starts the website by then, or why there is none. */
const starts = (text: string, around = beside(), target = "") => {
    const placed = put(text, around, target);
    if (!("text" in placed)) {
        return placed.whyNot;
    }
    expect(takenOut(placed.text), "to the letter").toBe(text);
    return (placed.text.split("\n").find((one) => one.includes("/maze/cantic-maze")) ?? "").replace(NUMBER, "cs");
};

/** What Rails 8 writes for a new website. */
const RAILS = `# syntax=docker/dockerfile:1
# check=error=true

ARG RUBY_VERSION=3.4.1
FROM docker.io/library/ruby:$RUBY_VERSION-slim AS base
WORKDIR /rails
RUN apt-get update -qq && \\
    apt-get install --no-install-recommends -y curl libjemalloc2 && \\
    rm -rf /var/lib/apt/lists /var/cache/apt/archives
ENV RAILS_ENV="production" \\
    BUNDLE_DEPLOYMENT="1"
FROM base AS build
COPY . .
RUN SECRET_KEY_BASE_DUMMY=1 ./bin/rails assets:precompile
# Final stage for app image
FROM base
COPY --from=build /rails /rails
USER 1000:1000

# Entrypoint prepares the database.
ENTRYPOINT ["/rails/bin/docker-entrypoint"]

# Start server via Thruster by default, this can be overwritten at runtime
EXPOSE 80
CMD ["./bin/thrust", "./bin/rails", "server"]
`;
/** The script that comes with that, in the versions before it and since. */
const PREPARES = (looks: string) => `#!/bin/bash -e

# Enable jemalloc for reduced memory usage and latency.
if [ -z "\${LD_PRELOAD+x}" ]; then
    LD_PRELOAD=$(find /usr/lib -name libjemalloc.so.2 -print -quit)
    export LD_PRELOAD
fi

# If running the rails server then create or migrate existing database
if ${looks}; then
  ./bin/rails db:prepare
fi

exec "\${@}"
`;
/** What .NET writes. */
const DOTNET = `FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS base
USER $APP_UID
WORKDIR /app
EXPOSE 8080
EXPOSE 8081

FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
RUN dotnet publish "./shop.csproj" -c Release -o /app/publish

FROM base AS final
COPY --from=publish /app/publish .
ENTRYPOINT ["dotnet", "shop.dll"]`;

const NOBODY_KNOWS = "it cannot be told whether your website can be given another port to listen at";

describe("a Dockerfile", () => {
    it("is read instruction by instruction, over as many lines as each has", () => {
        const text = 'FROM a\n# CMD ["no"]\nRUN one && \\\n    # a remark\n    two\n  cmd ["x", \\\n  "y"]\r\nRUN <<EOF\nCMD ["neither"]\nEOF\nEXPOSE 80\n';
        expect(instructionsOf(text).map(({ word, said, at }) => [word, said, text.slice(at, at + said.length) === said])).toEqual([
            ["FROM", "a", true],
            ["RUN", "one && \\\n    # a remark\n    two", true],
            ["CMD", '["x", \\\n  "y"]', true],
            ["RUN", '<<EOF\nCMD ["neither"]\nEOF', true],
            ["EXPOSE", "80", true],
        ]);
    });

    it("has it put in before the words that start the website, as many frameworks and people write them", () => {
        for (const [text, last, port] of [
            [DOTNET, `ENTRYPOINT ["/maze/cantic-maze", "${NUMBER}", "--port", "ASPNETCORE_HTTP_PORTS:8080", "--", "dotnet", "shop.dll"]`, 8080],
            ['FROM python:3.13\nCOPY . .\nCMD ["fastapi", "run", "app/main.py", "--port", "80"]\n', `CMD ["/maze/cantic-maze", "${NUMBER}", "--", "fastapi", "run", "app/main.py", "--port", "80"]\n`, 80],
            ["FROM python:3.13\nEXPOSE 8000\nCMD python manage.py migrate --noinput && gunicorn shop.wsgi -b 0.0.0.0:8000 -w 3\n", `CMD python manage.py migrate --noinput && /maze/cantic-maze ${NUMBER} -- gunicorn shop.wsgi -b 0.0.0.0:8000 -w 3\n`, 8000],
            ["FROM python:3.13\nCMD exec gunicorn --bind :$PORT --workers 1 main:app\n", `CMD exec /maze/cantic-maze ${NUMBER} -- gunicorn --bind :$PORT --workers 1 main:app\n`, 0],
            ["FROM python:3.13\nCMD gunicorn shop.wsgi \\\n    --bind 0.0.0.0:8080 \\\n    --workers 4\n", `CMD /maze/cantic-maze ${NUMBER} -- gunicorn shop.wsgi \\\n    --bind 0.0.0.0:8080 \\\n    --workers 4\n`, 8080],
            ['FROM python:3.13\nCMD [ "flask", "run", "--host=0.0.0.0" ]\n', `CMD [ "/maze/cantic-maze", "${NUMBER}", "--port", "FLASK_RUN_PORT:5000", "--", "flask", "run", "--host=0.0.0.0" ]\n`, 5000],
            ['FROM ruby:3.4\nENTRYPOINT ["/usr/bin/tini", "--"]\nEXPOSE 3000\nCMD ["rails", "server", "-b", "0.0.0.0"]\n', `CMD ["/maze/cantic-maze", "${NUMBER}", "--port", "PORT:3000", "--", "rails", "server", "-b", "0.0.0.0"]\n`, 3000],
            ['FROM python:3.13\nENTRYPOINT ["tini", "-g", "--", "gunicorn", "-b", ":8000", "app"]\n', `ENTRYPOINT ["tini", "-g", "--", "/maze/cantic-maze", "${NUMBER}", "--", "gunicorn", "-b", ":8000", "app"]\n`, 8000],
            ['FROM python:3.13\nENTRYPOINT ["python"]\nCMD ["-m", "uvicorn", "main:app", "--port", "8001"]\n', `ENTRYPOINT ["/maze/cantic-maze", "${NUMBER}", "--when", "-m uvicorn main:app --port 8001", "--", "python"]\nCMD ["-m", "uvicorn", "main:app", "--port", "8001"]\n`, 8001],
            ["FROM python:3.13\nCMD DEBUG=0 NAME='a shop' exec gunicorn app -b :8000\n", `CMD DEBUG=0 NAME='a shop' exec /maze/cantic-maze ${NUMBER} -- gunicorn app -b :8000\n`, 8000],
            ['FROM python:3.13\nCMD ["sh", "-c", "alembic upgrade head && uvicorn main:app --port 8000"]\n', `CMD ["/maze/cantic-maze", "${NUMBER}", "--", "sh", "-c", "alembic upgrade head && uvicorn main:app --port 8000"]\n`, 8000],
        ] as [string, string, number][]) {
            const placed = put(text);
            if (!("text" in placed)) {
                throw new Error(`${text}\n${placed.whyNot}`);
            }
            expect(placed.text.endsWith(last), placed.text).toBe(true);
            expect(placed.port, text).toBe(port);
            expect(placed.text.split(BRINGS)).toHaveLength(2);
            // It lies in the stage that is started, before anything that starts.
            expect(placed.text.indexOf(BRINGS)).toBeGreaterThan(placed.text.lastIndexOf("\nFROM "));
            expect(isIn(placed.text)).toBe(true);
            expect(takenOut(placed.text), "to the letter").toBe(text);
        }
    });

    it("goes on having its own script see what it saw before, where that goes by it: it may be what prepares the database", () => {
        const [server, thrust] = ["./bin/rails server", "./bin/thrust ./bin/rails server"];
        const before = RAILS.replace('"./bin/thrust", ', "");
        for (const looks of ['[ "${1}" == "./bin/rails" ] && [ "${2}" == "server" ]', '[ "${@: -2:1}" == "./bin/rails" ] && [ "${@: -1:1}" == "server" ]']) {
            const files = beside({ "bin/docker-entrypoint": PREPARES(looks), "config/puma.rb": 'port ENV.fetch("PORT", 3000)\n' });
            expect(starts(before, files)).toBe(`ENTRYPOINT ["/maze/cantic-maze", "cs", "--when", "${server}", "--port", "PORT:3000", "--", "/rails/bin/docker-entrypoint"]`);
            expect(starts(RAILS, files)).toBe(`ENTRYPOINT ["/maze/cantic-maze", "cs", "--when", "${thrust}", "--port", "HTTP_PORT:80", "--", "/rails/bin/docker-entrypoint"]`);
        }
        const text = (cmd: string) => `FROM x\nEXPOSE 3000\nENTRYPOINT ["./entrypoint.sh"]\nCMD ${cmd}\n`;
        // It only knows a name for the website, or gives it more words.
        expect(starts(text('["web"]'), beside({ "entrypoint.sh": '#!/bin/sh\ncase "$1" in\n  web)\n    exec bundle exec rails server -b 0.0.0.0\n    ;;\n  worker)\n    exec bundle exec sidekiq\n    ;;\nesac\n' }))).toBe('ENTRYPOINT ["/maze/cantic-maze", "cs", "--when", "web", "--port", "PORT:3000", "--", "./entrypoint.sh"]');
        expect(starts(text('["--bind", "0.0.0.0:8000", "--workers", "3"]'), beside({ "entrypoint.sh": '#!/bin/sh\nset -e\nexec gunicorn shop.wsgi "$@"\n' }))).toBe('ENTRYPOINT ["/maze/cantic-maze", "cs", "--when", "--bind 0.0.0.0:8000 --workers 3", "--", "./entrypoint.sh"]');
        // One that starts whatever it is given, and looks at nothing, may as well start this.
        for (const last of ['exec "$@"', 'exec gosu app "${@}"', 'exec tini -- "$@"']) {
            expect(starts(text('["gunicorn", "-b", ":8000", "app"]'), beside({ "entrypoint.sh": `#!/bin/sh\n# $1 is the website\npython manage.py migrate\n${last}\n` })), last).toBe('CMD ["/maze/cantic-maze", "cs", "--", "gunicorn", "-b", ":8000", "app"]');
        }
        expect(starts(text('["gunicorn", "app"]'))).toBe("a script starts your website that is not in this folder (./entrypoint.sh)");
    });

    it("has it put in for a program of the website's own only where its code goes by a setting", () => {
        const go = 'FROM golang:1.25 AS build\nRUN go build -o /server\nFROM scratch\nCOPY --from=build /server /server\nEXPOSE 8080\nENTRYPOINT ["/server"]\n';
        expect(starts(go, beside({ "main.go": 'port := os.Getenv("PORT")\nif port == "" {\n\tport = "9090"\n}' }))).toBe('ENTRYPOINT ["/maze/cantic-maze", "cs", "--port", "PORT:9090", "--", "/server"]');
        expect(starts(go, beside({ "main.go": 'os.Getenv("PORT")' }))).toContain('"--port", "PORT:8080"');
        expect(starts(go.replace("EXPOSE 8080\n", ""), beside({ "main.go": 'os.Getenv("APP_PORT")' }))).toContain('"--port", "APP_PORT", "--"');
        for (const code of ["", 'http.ListenAndServe(":8080", nil)', 'os.Getenv("DB_PORT")']) {
            expect(starts(go, beside({ "main.go": code })), code).toBe(NOBODY_KNOWS);
        }
        const script = 'FROM python:3.13\nEXPOSE 8000\nCMD ["./start.sh"]\n';
        for (const [line, says] of [
            ["exec gunicorn -b 0.0.0.0:${PORT:-8001} app", '"--port", "PORT:8001"'],
            ["exec gunicorn -b 0.0.0.0:$APP_PORT app", '"--port", "APP_PORT:8000"'],
            ["exec gunicorn app", '"--port", "PORT:8000"'],
            ["exec gunicorn -b 0.0.0.0:8000 app", "./start.sh says at which port your website listens"],
            ["exec /server", NOBODY_KNOWS],
        ]) {
            expect(starts(script, beside({ "start.sh": `#!/bin/sh\npython manage.py migrate\n${line}\n` })), line).toContain(says);
        }
        // A website in Sinatra goes by PORT itself.
        expect(starts('FROM ruby:3.4\nCMD ["ruby", "app.rb"]\n', beside({ "app.rb": 'require "sinatra"' }, "in Ruby, on Sinatra"))).toContain('"--port", "PORT:4567"');
        expect(starts('FROM ruby:3.4\nCMD ["ruby", "app.rb"]\n', beside({ "app.rb": 'require "sinatra"\nset :port, 80' }, "in Ruby, on Sinatra"))).toContain("app.rb says at which port your website listens");
    });

    it("goes by what the settings of a website in Java and .NET say", () => {
        const java = 'FROM eclipse-temurin:21\nEXPOSE 8080\nENTRYPOINT ["java", "-jar", "/app.jar"]\n';
        const [spring, main] = ["in Java, on Spring Boot", "src/main/resources/application"];
        for (const [files, says] of [
            [{}, '"SERVER_PORT:8080"'],
            [{ [`${main}.properties`]: "spring.application.name=shop\nserver.port=9090\n" }, '"SERVER_PORT:9090"'],
            [{ [`${main}.properties`]: "server.port=${PORT:9000}\nmanagement.server.port=9001\n" }, '"PORT:9000"'],
            [{ [`${main}.yml`]: "server:\n  port: 9090\n---\nspring:\n  config:\n    activate:\n      on-profile: prod\n" }, '"SERVER_PORT:9090"'],
            [{ [`${main}.yml`]: "server.port: ${HTTP_PORT:9191}\n" }, '"HTTP_PORT:9191"'],
            [{ [`${main}.yml`]: "server:\n  port: 9090\n", [`${main}-prod.yml`]: "server:\n  port: 80\n" }, "its settings say several ports"],
            [{ [`${main}.yml`]: 'server: {port: 1}\n? odd\n: port: x\n' }, `what ${main}.yml says is not known here`],
        ] as [Record<string, string>, string][]) {
            expect(starts(java, beside(files, spring)), JSON.stringify(files)).toContain(says);
        }
        expect(starts(java, beside({ [`${main}.properties`]: "quarkus.http.port=8081\n" }, "in Java, on Quarkus"))).toContain('"QUARKUS_HTTP_PORT:8081"');
        // Built with something else, nobody can say what it goes by.
        expect(starts(java, beside({}, "in Java"))).toBe(NOBODY_KNOWS);
        for (const [files, says] of [
            [{ "Program.cs": "app.Run();" }, '"ASPNETCORE_HTTP_PORTS:8080"'],
            [{ "Program.cs": 'app.Run("http://0.0.0.0:5000");' }, "Program.cs says at which port your website listens"],
            [{ "Program.cs": "options.ListenAnyIP(5000);" }, "Program.cs says at which port"],
            [{ "appsettings.json": '{ "Kestrel": { "Endpoints": { "Http": { "Url": "http://*:5000" } } } }' }, "appsettings.json says at which port"],
            [{ "appsettings.Development.json": '{ "Kestrel": { "Endpoints": { "Http": { "Url": "http://*:5000" } } } }' }, '"ASPNETCORE_HTTP_PORTS:8080"'],
        ] as [Record<string, string>, string][]) {
            expect(starts(DOTNET, beside(files, "in .NET")), JSON.stringify(files)).toContain(says);
        }
        // A program of its own is one in .NET as well.
        expect(starts('FROM x\nENTRYPOINT ["./shop"]\n', beside({}, "in .NET"))).toContain('"ASPNETCORE_HTTP_PORTS:8080"');
    });

    it("is left alone where it cannot be told what starts the website, or how", () => {
        for (const [text, why] of [
            ["FROM tomcat:11\nCOPY shop.war /usr/local/tomcat/webapps/\n", "it does not say what starts your website"],
            ['FROM ruby:3.4\nENTRYPOINT ["./entrypoint.sh"]\n', "a script starts your website that is not in this folder (./entrypoint.sh)"],
            ["FROM python:3.13\nCMD gunicorn app -b :8000 | tee log\n", "what starts your website is more than one command"],
            ["FROM python:3.13\nCMD (celery worker &) && gunicorn app -b :8000 &\n", "what starts your website is more than one command"],
            ["FROM python:3.13\nCMD PORT=$(cat port) gunicorn app\n", "what starts your website is more than one command"],
            ["# escape=`\nFROM mcr.microsoft.com/windows/servercore\nCMD x -p 80\n", "it is made for Windows"],
            ["FROM mcr.microsoft.com/dotnet/aspnet:9.0-nanoserver-ltsc2022\nCMD x -p 80\n", "it is made for Windows"],
            ['FROM rust\nCMD ["./shop"]\n', NOBODY_KNOWS],
            ["FROM x\nCMD echo 'a; b' ; gunicorn 'app -b :8000\n", "what starts your website is more than one command"],
            ['FROM x\nENTRYPOINT ["python"]\nCMD app.py --port 8000\n', "what starts your website stands in two places, and one of them is a line for a shell"],
            ["FROM x\nCMD bundle exec puma\n", NOBODY_KNOWS],
        ]) {
            expect(starts(text), text).toBe(why);
        }
        expect(put("RUN x\n")).toEqual({ whyNot: "it does not say what it is made from" });
    });

    it("is told what to change first where nothing can stand in front as it is", () => {
        const says = (words: string, files = {}) => put(`FROM x\nCMD ${words}\n`, beside(files)) as { whyNot: string; first?: string };
        // Behind something that speaks HTTPS, and not in front of it.
        for (const words of ["hypercorn app:app --certfile a.crt --keyfile a.key --bind 0.0.0.0:443", "gunicorn --bind 0.0.0.0:443 app", "java -jar app.jar --server.ssl.key-store=a.p12", "dotnet shop.dll --urls https://+:5001"]) {
            expect(says(words).whyNot, words).toBe("your website speaks HTTPS itself, and Cantic Maze has to come behind whatever does");
        }
        expect(says("uwsgi --socket :8000 --module shop.wsgi").first).toContain('"http-socket" in the place of "socket"');
        expect(says("uwsgi --ini uwsgi.ini", { "uwsgi.ini": "[uwsgi]\nsocket = :8000\n" }).whyNot).toContain("speaks uWSGI with the web server in front of it");
        expect(starts("FROM x\nCMD uwsgi --http :8000 --module shop.wsgi\n")).toContain("-- uwsgi --http :8000");
        expect(says("uwsgi --ini uwsgi.ini", { "uwsgi.ini": "[uwsgi]\nhttp-socket = :8000\n" }).whyNot).toContain("uwsgi.ini says at which port your website listens");
        for (const words of ["gunicorn --bind unix:/run/shop.sock app", "uvicorn main:app --uds /run/shop.sock"]) {
            expect(says(words), words).toEqual({ whyNot: "your website listens at a file in the place of a port", first: "Have it listen at a port, such as 0.0.0.0:8000, and run this again." });
        }
        expect(says("uvicorn main:app --port 8000 --forwarded-allow-ips 10.0.0.5").whyNot).toContain("it believes only 10.0.0.5 who its visitors are");
        for (const all of ['"*"', "127.0.0.1", "10.0.0.0/8"]) {
            expect(starts(`FROM x\nCMD uvicorn main:app --port 8000 --forwarded-allow-ips ${all}\n`), all).toContain("cs -- uvicorn");
        }
        expect(starts("FROM x\nCMD waitress-serve --listen=*:80 --url-scheme=https app:app\n")).toContain("-- waitress-serve");
    });

    it("has what real projects write: a port under a name of its own, an empty entry point, settings in a file", () => {
        expect(starts('FROM x\nEXPOSE 8080\nCMD ["sh", "-c", "uvicorn main:app --port ${ACP_BIND_PORT:-8080}"]\n')).toBe('CMD ["/maze/cantic-maze", "cs", "--", "sh", "-c", "uvicorn main:app --port ${ACP_BIND_PORT:-8080}"]');
        expect(starts('FROM x\nCMD ["sh", "-c", "export HTTP_PORT=${HTTP_PORT:-${PORT:-8080}}; exec thrust puma -C config/puma.rb"]\n')).toContain('"cs", "--", "sh"');
        expect(starts('FROM x\nENTRYPOINT []\nCMD ["uvicorn", "main:app", "--port", "8080"]\n')).toBe('CMD ["/maze/cantic-maze", "cs", "--", "uvicorn", "main:app", "--port", "8080"]');
        expect(starts('FROM x\nCMD ["bundle" "exec" "puma"]\n')).toBe("it has a list that is not written as one");
        expect(starts("FROM x\nCMD streamlit run --server.port 8080 app.py\n")).toBe("CMD /maze/cantic-maze cs -- streamlit run --server.port 8080 app.py");
        // The port of a database is none of the website's.
        expect(starts("FROM x\nCMD wait-for db:$DB_PORT && ./shop\n")).toBe(NOBODY_KNOWS);
        const PUMA = "FROM ruby:3.4\nEXPOSE 3000\nCMD bundle exec puma -C config/puma.rb\n";
        const WITH = "CMD /maze/cantic-maze cs --port PORT:3000 -- bundle exec puma -C config/puma.rb";
        const FIXED = "config/puma.rb says at which port your website listens";
        expect(starts(PUMA, beside({ "config/puma.rb": 'threads 5, 5\nport ENV.fetch("PORT", 3000)\n' }))).toBe(WITH);
        expect(starts(PUMA, beside({ "config/puma.rb": "threads 5, 5\n# port 3000\n" }))).toBe(NOBODY_KNOWS);
        expect(starts(PUMA, beside({ "config/puma.rb": 'bind "tcp://0.0.0.0:3000"\n' }))).toBe(FIXED);
        expect(starts(PUMA, beside({ "config/puma.rb": 'bind "unix:///run/puma.sock"\n' }))).toBe("config/puma.rb has your website listen at a file in the place of a port");
        expect(starts(PUMA)).toBe("what config/puma.rb says is not known here");
        // Some read a file that nobody has named.
        expect(starts('FROM ruby:3.4\nCMD ["bin/rails", "server"]\n', beside({ "config/puma.rb": "port 3000\n" }))).toBe(FIXED);
        expect(starts("FROM python:3.13\nCMD gunicorn app:app\n", beside({ "gunicorn.conf.py": 'bind = "0.0.0.0:8000"\n' }))).toContain("gunicorn.conf.py says at which port");
        expect(starts("FROM python:3.13\nCMD gunicorn app:app\n", beside({ "gunicorn.conf.py": 'bind = f"0.0.0.0:{os.environ.get(\'PORT\', \'8080\')}"\n' }))).toContain("--port PORT:8080 --");
    });

    it("could have it put in where its owner changes something, and is told what", () => {
        for (const [text, files, better] of [
            ["FROM rust\nCMD ./shop\n", {}, "Have it listen at the port that the setting PORT says, and run this again."],
            ["FROM x\nCMD puma -C config/puma.rb\n", { "config/puma.rb": "port 3000\n" }, "Have it listen at the port that the setting PORT says, and run this again."],
            [DOTNET, { "Program.cs": 'app.Run("http://*:80")' }, "Have it listen at the port that the setting ASPNETCORE_HTTP_PORTS says, and run this again."],
        ] as [string, Record<string, string>, string][]) {
            expect(put(text, beside(files, text === DOTNET ? "in .NET" : undefined)), text).toMatchObject({ better });
        }
    });

    it("has it put into the part that the website is made from", () => {
        const text = 'FROM python:3.13 AS base\nFROM base AS production\nCMD ["gunicorn", "-b", ":8000", "app"]\nFROM base AS development\nCMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]\n';
        expect(starts(text)).toContain('"runserver"');
        expect(starts(text, beside(), "production")).toContain('"gunicorn"');
        expect(starts(text, beside(), "staging")).toBe("there is no part in it that is called staging");
    });

    it("has it taken out again also where somebody has tidied up around it", () => {
        const placed = put('FROM x\nENTRYPOINT ["python"]\nCMD ["app.py", "--port", "8000"]\n');
        const tidy = "text" in placed ? placed.text.replace(/", "/g, '","') : "";
        expect(tidy).toContain(`["/maze/cantic-maze","${NUMBER}","--when","app.py --port 8000","--","python"]`);
        expect(takenOut(tidy)).toBe('FROM x\nENTRYPOINT ["python"]\nCMD ["app.py","--port","8000"]\n');
    });

    it("is brought up to date in place", () => {
        const placed = put(RAILS, beside({ "bin/docker-entrypoint": PREPARES('[ "$1" = "x" ]') }));
        const text = "text" in placed ? placed.text : "";
        const other = `cs_${"cd".repeat(16)}`;
        const renewed = renewedIn(text, other, "2.0.0");
        expect(renewed).toBe(text.replace("cantic-maze:1.2.3", "cantic-maze:2.0.0").replace(NUMBER, other));
        expect(takenOut(renewed)).toBe(RAILS);
        expect([isIn(RAILS), takenOut(RAILS) === RAILS]).toEqual([false, true]);
    });
});
