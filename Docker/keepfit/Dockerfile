FROM php:8.4-apache
ENV KEEPFIT_PULSE=1

RUN if ! php -m | grep -qx mbstring; then \
        apt-get update && apt-get install -y --no-install-recommends libonig-dev \
        && docker-php-ext-install mbstring; \
    fi \
    && docker-php-ext-install pdo_mysql \
    && a2enmod rewrite \
    && mkdir -p /var/www/keepfit/data \
    && chown www-data:www-data /var/www/keepfit/data

WORKDIR /var/www/keepfit
COPY --chown=root:root public/ public/
COPY storage.php pulse.php habit-route.php seasons.php distribution.php ./
COPY Docker/keepfit/import.php Docker/keepfit/import.php
COPY Docker/keepfit/apache.conf /etc/apache2/sites-available/000-default.conf
COPY Docker/keepfit/php.ini /usr/local/etc/php/conf.d/keepfit.ini

RUN php --ri mbstring && php -r 'exit(mb_strlen("Я🙂") === 2 && mb_substr("Я🙂", 1) === "🙂" ? 0 : 1);'

EXPOSE 80
