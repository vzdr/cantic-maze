#!/bin/sh
# Puts Cantic Maze in front of a website on a Linux server, and takes it out again.
#
#   curl -fsSL @ENDPOINT@/linux.sh | sh -s -- yourwebsite.com
#   curl -fsSL @ENDPOINT@/linux.sh | sh -s -- remove yourwebsite.com
#
# With --dry-run at the end it shows what it would change, and changes nothing.
# It needs root. Whoever is somebody else is asked for their password by sudo.
#
# It is for a Linux with systemd, and a website that nginx, Caddy or Apache passes its visitors to.
# This script only gets two things: Node.js from nodejs.org, and the plugin. Both are compared with the
# sums below before anything of them runs. They go to /opt/cantic-maze. Nothing else on the server is
# installed or updated. The rest is done by the plugin's own installer, which you can read here:
# https://github.com/vzdr/cantic-maze/blob/main/src/server.ts
set -eu

# All of it is in here, so that half a download does nothing.
main() {
    endpoint='@ENDPOINT@'
    version='@VERSION@'
    maze_sum='@SUM@'
    node_version=24.24.0
    x64_sum=dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937
    arm64_sum=b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8
    home=/opt/cantic-maze
    by_hand='https://github.com/vzdr/cantic-maze/blob/main/docs/any-language.md#on-a-server-without-docker'

    [ "$(uname -s)" = Linux ] || stop "This is for the Linux server that your website runs on."
    # Everybody on a server can see the words that a program was started with, and sudo writes them down. So a key goes beside them.
    key=${MAZE_KEY:-} is_next=''
    for word in "$@"; do
        shift
        if [ -n "$is_next" ]; then
            key=$word is_next=''
        elif [ "$word" = --key ]; then
            is_next=yes
        else
            set -- "$@" "$word"
        fi
    done
    [ -z "$is_next" ] || set -- "$@" --key
    key=$(printf '%s' "$key" | tr -cd 'A-Za-z0-9_.,:=-')
    if [ "$(id -u)" != 0 ]; then
        command -v sudo >/dev/null || stop "This changes the settings of your web server, so it needs root. Sign in as root, and run it again."
        echo "This changes the settings of your web server, so it needs root. sudo may ask for your password."
        # What this runs from is read already. So it is fetched once more, for root.
        if command -v curl >/dev/null; then
            script=$(curl -fsSL "$endpoint/linux.sh")
        else
            script=$(wget -qO- "$endpoint/linux.sh")
        fi || stop "$endpoint/linux.sh could not be downloaded. Nothing was changed."
        { echo "MAZE_KEY='$key'"; printf '%s\n' "$script"; } | sudo sh -s -- "$@"
        exit
    fi
    case "$(uname -m)" in
        x86_64 | amd64) kind=x64 sum=$x64_sum ;;
        aarch64 | arm64) kind=arm64 sum=$arm64_sum ;;
        *) stop "There is no Node.js for this kind of processor ($(uname -m)). Here is how to do it by hand:
  $by_hand" ;;
    esac
    # Node.js needs version 2.28 of the C library, which came with Debian 10, Ubuntu 20.04 and Red Hat 8.
    library=$(getconf GNU_LIBC_VERSION 2>/dev/null | sed 's/^glibc //') || library=''
    case "$library" in
        2.2[89]* | 2.[3-9][0-9]* | [3-9].*) ;;
        *) stop "This Linux is too old for Node.js, or of another kind (C library: ${library:-another one}). Here is how to do it by hand:
  $by_hand" ;;
    esac
    for tool in tar gzip sha256sum; do
        command -v "$tool" >/dev/null || stop "This needs $tool, and it is not here. Install it and run this again."
    done

    umask 022
    mkdir -p "$home"
    # One at a time: two websites of a server may be deployed at the same moment.
    if command -v flock >/dev/null; then
        exec 9>"$home/.lock"
        if ! flock -n 9; then
            echo "Cantic Maze is at work on this server already. This waits until that is done."
            flock -w 300 9 || stop "That is still not done after five minutes. Run this again later."
            mkdir -p "$home"
        fi
    fi
    made=$home
    node="$home/node-v$node_version/bin/node"
    if [ ! -x "$node" ]; then
        echo "Getting Node.js $node_version from nodejs.org, for Cantic Maze alone."
        name="node-v$node_version-linux-$kind"
        get "${NODEJS_ORG_MIRROR:-https://nodejs.org/dist}/v$node_version/$name.tar.gz" "$sum"
        unpack "$home/node-v$node_version" "$name/bin/node" "$name/LICENSE"
    fi
    if [ ! -f "$home/$version/dist/cli.js" ]; then
        get "$endpoint/pkg/maze-$version.tgz" "$maze_sum"
        unpack "$home/$version"
    fi
    launcher
    if command -v restorecon >/dev/null; then
        restorecon -R "$home" || true
    fi

    # Another service than ours has to be named, but where the plugin guards by itself and needs none.
    case "$endpoint $* " in
        "https://maze.cantic.ai "* | *" alone "*) ;;
        *) set -- "$@" --endpoint "$endpoint" ;;
    esac
    # This script came in where somebody would type. What is asked is answered at the terminal, if there is one.
    from=/dev/null
    if (: </dev/tty) 2>/dev/null; then
        from=/dev/tty
    fi
    code=0
    HOME=$root MAZE_KEY=$key "$node" "$home/$version/dist/cli.js" server "$@" <"$from" || code=$?

    # What no website runs on any more.
    for old in "$home"/*/; do
        old=${old%/}
        [ -d "$old" ] || continue
        [ "$old" = "$home/$version" ] || [ "$old" = "$home/node-v$node_version" ] || grep -qs "$old/" /etc/systemd/system/cantic-maze-*.service || rm -rf "$old"
    done
    return "$code"
}

# Says why it goes no further, and leaves nothing behind where Cantic Maze stands in front of no website here.
stop() {
    echo "Stopped: $1" >&2
    [ -z "${made:-}" ] || [ -d /etc/cantic-maze ] || rm -rf "$made"
    exit 1
}

# Gets a file, and stops where it is not the one that this script was made with.
get() {
    if command -v curl >/dev/null; then
        curl -fsSL --retry 3 -o "$home/.new" "$1"
    elif command -v wget >/dev/null; then
        wget -q -O "$home/.new" "$1"
    else
        stop "This needs curl or wget."
    fi || {
        rm -f "$home/.new"
        stop "$1 could not be downloaded. Nothing was changed."
    }
    if ! echo "$2  $home/.new" | sha256sum -c - >/dev/null 2>&1; then
        rm -f "$home/.new"
        stop "What came from $1 is not what it should be. Nothing of it was run, and nothing was changed."
    fi
}

# Puts what was fetched into a folder of its own: all of it, or only the files that are named.
unpack() {
    folder=$1
    shift
    rm -rf "$folder" "$folder.new"
    mkdir -p "$folder.new"
    if ! tar -xzf "$home/.new" -C "$folder.new" --strip-components=1 --no-same-owner "$@"; then
        rm -rf "$folder.new" "$home/.new"
        stop "It could not be unpacked. Is the disk full? Nothing was changed."
    fi
    mv "$folder.new" "$folder"
    rm -f "$home/.new"
}

# What looks after it later: check, update, open, remove. A newer version comes the way this one came.
launcher() {
    root=$(getent passwd 0 2>/dev/null | cut -d: -f6) || root=''
    root=${root:-/root}
    cat >"$home/cantic-maze.new" <<END
#!/bin/sh
# Looks after Cantic Maze on this server.
#
#   $home/cantic-maze check
#   $home/cantic-maze update
#   $home/cantic-maze remove yourwebsite.com
if [ "\$(id -u)" != 0 ]; then
    command -v sudo >/dev/null || { echo "This needs root. Sign in as root, and run it again." >&2; exit 1; }
    exec sudo $home/cantic-maze "\$@"
fi
if [ "\${1:-}" = update ]; then
    if script=\$(curl -fsSL $endpoint/linux.sh || wget -qO- $endpoint/linux.sh); then
        exec sh -c "\$script" sh "\$@"
    fi
    echo "$endpoint/linux.sh could not be downloaded, so this goes on with the version that is here."
fi
# One at a time: nothing is taken out while an update is at work.
case "\${1:-}" in update | remove)
    if command -v flock >/dev/null; then
        exec 9>$home/.lock
        if ! flock -n 9; then
            echo "Cantic Maze is at work on this server already. This waits until that is done."
            flock -w 300 9 || { echo "Stopped: That is still not done after five minutes. Run this again later." >&2; exit 1; }
            # Another version may be there by now, or nothing any more.
            [ -x $home/cantic-maze ] || { echo "Cantic Maze stands in front of no website here any more."; exit 0; }
            exec $home/cantic-maze "\$@"
        fi
    fi ;;
esac
HOME=$root exec $node $home/$version/dist/cli.js server "\$@"$([ "$endpoint" = https://maze.cantic.ai ] || echo " --endpoint $endpoint")
END
    chmod 755 "$home/cantic-maze.new"
    mv "$home/cantic-maze.new" "$home/cantic-maze"
}

main "$@"
