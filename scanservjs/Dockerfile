FROM sbs20/scanservjs:latest

RUN apt-get update && apt-get install -y \
    wget libqt5widgets5 \
    && wget -q "https://download3.ebz.epson.net/dsc/f/03/00/17/08/12/9f3fec0ae80aa5c36f5170377ebcc38c93251e23/epsonscan2-bundle-6.7.80.0.x86_64.deb.tar.gz" \
       -O /tmp/epsonscan2.tar.gz \
    && tar -xzf /tmp/epsonscan2.tar.gz -C /tmp \
    && dpkg -i /tmp/epsonscan2-bundle-6.7.80.0.x86_64.deb/core/epsonscan2_6.7.80.0-1_amd64.deb \
    && apt-get install -f -y \
    && rm -rf /tmp/epsonscan2* /var/lib/apt/lists/*
