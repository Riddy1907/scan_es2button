FROM debian:bookworm-slim AS builder

RUN apt-get update && apt-get install -y \
    curl pkg-config clang make libusb-1.0-0-dev \
    && rm -rf /var/lib/apt/lists/*

RUN curl https://sh.rustup.rs -sSf | sh -s -- -y --default-toolchain stable
ENV PATH="/root/.cargo/bin:${PATH}"

RUN curl -L https://github.com/janrueth/es2button/archive/624df7ac087cd7e3ca5ca79d7e811c68e5fca8d5.tar.gz \
    | tar -xz -C /tmp \
    && cd /tmp/es2button-624df7ac087cd7e3ca5ca79d7e811c68e5fca8d5/es2button \
    && cargo build --release \
    && cp /tmp/es2button-624df7ac087cd7e3ca5ca79d7e811c68e5fca8d5/target/release/es2button /usr/local/bin/es2button

FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y \
    libusb-1.0-0 \
    sane-utils \
    libsane \
    wget \
    img2pdf \
    ghostscript \
    imagemagick \
    bc \
    libqt5widgets5 \
    usbutils \
    && rm -rf /var/lib/apt/lists/*

RUN wget -q "https://download3.ebz.epson.net/dsc/f/03/00/17/08/12/9f3fec0ae80aa5c36f5170377ebcc38c93251e23/epsonscan2-bundle-6.7.80.0.x86_64.deb.tar.gz" \
    -O /tmp/epsonscan2.tar.gz \
    && tar -xzf /tmp/epsonscan2.tar.gz -C /tmp \
    && dpkg -i /tmp/epsonscan2-bundle-6.7.80.0.x86_64.deb/core/epsonscan2_6.7.80.0-1_amd64.deb \
    && apt-get install -f -y \
    && rm -rf /tmp/epsonscan2*

COPY --from=builder /usr/local/bin/es2button /usr/local/bin/es2button
COPY scripts/on-button.sh /etc/es2button/entrypoint
RUN chmod +x /etc/es2button/entrypoint

COPY scripts/run-loop.sh /usr/local/bin/run-loop.sh
RUN chmod +x /usr/local/bin/run-loop.sh
CMD ["/usr/local/bin/run-loop.sh"]
