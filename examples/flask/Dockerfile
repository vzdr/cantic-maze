FROM python:3.13-slim
WORKDIR /shop
RUN pip install --no-cache-dir flask gunicorn
COPY shop.py ./
# Cantic Maze: these two lines. Before, the last one was CMD ["gunicorn", "-b", "0.0.0.0:8000", "shop:app"]
# cs_alone means only the lock. It never contacts us or anybody else.
COPY --from=ghcr.io/vzdr/cantic-maze:0.13.0 /maze /maze
CMD ["/maze/cantic-maze", "cs_alone", "--", "gunicorn", "-b", "0.0.0.0:8000", "shop:app"]
