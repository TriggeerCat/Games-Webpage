/*
 * Games Webpage — модель архітектури C4 (Architecture as Code)
 * Перегляд: docker run -it --rm -p 8080:8080 -v $(pwd)/docs/architecture:/usr/local/structurizr structurizr/lite
 * Потім відкрити http://localhost:8080
 */
workspace "Games Webpage" "Платформа онлайн-ігор у кімнатах у реальному часі" {

    model {
        player = person "Гравець" "Створює нікнейм і кімнати, приєднується за кодом і грає в ігри."
        host = person "Хост кімнати" "Гравець з правами керування кімнатою (вигнати, передати хоста, обрати гру)."
        ops = person "Оператор / DevOps" "Розгортає систему, стежить за метриками й логами, реагує на алерти." "Ops"

        github = softwareSystem "GitHub" "Git-репозиторій, GitHub Actions (CI/CD), GitHub Container Registry." "External"
        telegram = softwareSystem "Telegram" "Канал для алертів від Alertmanager." "External"

        gw = softwareSystem "Games Webpage" "Платформа онлайн-ігор у кімнатах: хрестики-нулики, «Ну дуже гучні бібліотекарі»." {

            web = container "Web Server" "Віддає зібрану SPA, gzip, кешування статики." "nginx" "Web"

            spa = container "Single-Page Application" "Лобі, кімнати, екрани ігор. Провайдери стану Room/Game/TTT/VLL." "React 19, TypeScript, Vite, TanStack Router, Tailwind CSS, axios, socket.io-client" "Browser" {
                routes = component "Routes" "Маршрути /player/*, /room/actions/*, /room/$roomCode/game/*" "TanStack Router"
                providers = component "State Providers" "RoomProvider, GameProvider, TttProvider, VllProvider, MeProvider" "React Context"
                services = component "REST Services" "player.service, room.service" "axios"
                sockets = component "Socket Hooks" "useRoomSocket, useTicTacToeSocket, useVllSocket" "socket.io-client"
            }

            api = container "API & Realtime Server" "REST API для гравців і кімнат, WebSocket-події ігор, ігрова логіка, валідація." "Node.js, TypeScript, Express 5, Socket.IO 4, Mongoose, zod, helmet" "API" {
                restPlayer = component "Player module" "Router/Controller/Service/Middleware для /player" "Express"
                restRoom = component "Room module" "Router/Controller/Service для /room, генерація коду кімнати" "Express"
                roomHandler = component "Room socket handler" "join-room, leave-room, kick-player, transfer-host, select-game" "Socket.IO"
                tttHandler = component "Tic-Tac-Toe handler" "ttt:start-game, ttt:place-sign; TTTBoardState" "Socket.IO"
                vllHandler = component "Very Loud Librarians handler" "vll:start-round, vll:score-point; VllBoardState" "Socket.IO"
                metrics = component "Metrics & Health [planned]" "/metrics, /healthz, /readyz" "prom-client"
            }

            mongo = container "Database" "Довготривалі дані: колекції players, rooms." "MongoDB 7" "Database"
            redis = container "Realtime State Store" "Стан активних ігор, таймери раундів, pub/sub адаптер Socket.IO (ADR-0003)." "Redis 7" "Database,Planned"
            monitoring = container "Monitoring" "Метрики, логи, дашборди, алерти (ЛР 5)." "Prometheus, Grafana, Loki, Alloy, Alertmanager"
        }

        # Відношення рівня контексту / контейнерів
        player -> web "Відкриває сайт" "HTTPS"
        host -> web "Відкриває сайт" "HTTPS"
        web -> spa "Доставляє статичні файли" "HTTPS"
        player -> spa "Грає, створює кімнати" "Browser"
        host -> spa "Керує кімнатою, обирає гру" "Browser"

        spa -> api "Гравці, кімнати (cookie playerId)" "JSON/HTTPS"
        spa -> api "Ігрові події: join-room, ttt:place-sign, vll:score-point..." "Socket.IO/WSS"
        api -> mongo "Читає та записує гравців і кімнати" "Mongoose/TCP 27017"
        api -> redis "Стан ігор, pub/sub між репліками" "RESP/TCP 6379"
        monitoring -> api "Збирає метрики" "HTTP /metrics"
        monitoring -> telegram "Надсилає алерти" "HTTPS Bot API"
        ops -> monitoring "Переглядає дашборди та логи" "HTTPS"
        github -> gw "Збирає та розгортає Docker-образи" "GitHub Actions + Helm"

        # Відношення рівня компонентів
        spa.routes -> spa.providers "Використовує"
        spa.providers -> spa.services "Викликає"
        spa.providers -> spa.sockets "Підписується на події"
        spa.services -> api.restPlayer "REST" "JSON/HTTPS"
        spa.services -> api.restRoom "REST" "JSON/HTTPS"
        spa.sockets -> api.roomHandler "Події кімнати" "WSS"
        spa.sockets -> api.tttHandler "Події гри" "WSS"
        spa.sockets -> api.vllHandler "Події гри" "WSS"
        api.restPlayer -> mongo "players" "Mongoose"
        api.restRoom -> mongo "rooms" "Mongoose"
        api.roomHandler -> mongo "rooms" "Mongoose"
        api.tttHandler -> redis "Стан гри" "RESP"
        api.vllHandler -> redis "Стан гри, TTL раунду" "RESP"
        monitoring -> api.metrics "Scrape" "HTTP"

        # ---------------- Deployment: Development (Docker Compose, ЛР 2) ----------------
        deploymentEnvironment "Development" {
            deploymentNode "Ноутбук розробника" "" "Windows / macOS / Linux" {
                deploymentNode "Docker Engine" "" "Docker Compose, проєкт games-webpage" {
                    deploymentNode "frontend" "frontend-net; опубліковано 8080" "nginxinc/nginx-unprivileged:1.27-alpine" {
                        containerInstance web
                    }
                    deploymentNode "backend" "frontend-net + backend-net; expose 12250" "node:22-alpine, user node" {
                        containerInstance api
                    }
                    deploymentNode "mongo" "backend-net (internal); volume mongo-data" "mongo:7.0" {
                        containerInstance mongo
                    }
                }
            }
            deploymentNode "Браузер розробника" "" "Chrome / Firefox" {
                containerInstance spa
            }
        }

        # ---------------- Deployment: Staging VM (libvirt/KVM, ЛР 4) ----------------
        deploymentEnvironment "Staging" {
            deploymentNode "Linux-гіпервізор" "" "KVM + libvirt" {
                deploymentNode "games-staging-net" "NAT 10.10.10.0/24" "libvirt_network" {
                    deploymentNode "games-staging-app-01" "ufw: 22 (limit), 80, 443; fail2ban" "Ubuntu 24.04, 2 vCPU, 2 GB" {
                        deploymentNode "Docker Engine" "" "Docker CE + Compose plugin" {
                            deploymentNode "frontend" "" "nginx-unprivileged" {
                                containerInstance web
                            }
                            deploymentNode "backend" "" "node:22-alpine" {
                                containerInstance api
                            }
                            deploymentNode "mongo" "" "mongo:7.0" {
                                containerInstance mongo
                            }
                            deploymentNode "games-monitoring" "Prometheus, Alertmanager, Grafana, Loki, Alloy, cAdvisor, Node/Blackbox Exporter" "Docker Compose" {
                                containerInstance monitoring
                            }
                        }
                    }
                }
            }
            deploymentNode "GitHub Actions self-hosted runner" "CD: ansible-playbook deploy.yml" "на гіпервізорі" {
                infrastructureNode "Runner games-staging"
            }
        }

        # ---------------- Deployment: Production ----------------
        deploymentEnvironment "Production" {
            deploymentNode "Браузер гравця" "" "Chrome, Firefox, Safari" {
                containerInstance spa
            }

            cdn = deploymentNode "Cloudflare" "DNS, CDN, захист від DDoS" "Cloudflare" {
                dns = infrastructureNode "DNS + CDN" "games.example.com"
            }

            cloud = deploymentNode "Хмарний провайдер" "" "eu-central" {
                lb = infrastructureNode "Cloud Load Balancer" "L4-балансувальник" "TCP 443"

                k8s = deploymentNode "Kubernetes-кластер" "" "Managed Kubernetes" {
                    ingress = infrastructureNode "Ingress NGINX" "TLS (cert-manager, Let's Encrypt), sticky sessions для /socket.io" "ingress-nginx"

                    deploymentNode "namespace: games-prod" "" "Kubernetes Namespace" {
                        deploymentNode "Deployment: web" "2 репліки" "nginx:alpine" "" 2 {
                            containerInstance web
                        }
                        deploymentNode "Deployment: api" "HPA 2..10 реплік, 2 зони доступності" "node:22-alpine" "" 2 {
                            containerInstance api
                        }
                    }

                    deploymentNode "namespace: monitoring" "" "kube-prometheus-stack + Loki" {
                        containerInstance monitoring
                    }
                }
            }

            deploymentNode "MongoDB Atlas" "" "Managed MongoDB" {
                deploymentNode "Replica Set" "Primary + 2 Secondary у різних зонах" "MongoDB 7" "" 3 {
                    containerInstance mongo
                }
            }

            deploymentNode "Managed Redis" "" "Redis 7" {
                deploymentNode "Primary + Replica" "" "Redis 7" "" 2 {
                    containerInstance redis
                }
            }

            dns -> lb "Проксує трафік" "HTTPS/WSS"
            lb -> ingress "Передає трафік" "TCP 443"
        }
    }

    views {
        systemContext gw "SystemContext" "C4 Рівень 1 — System Context" {
            include *
            autoLayout lr
        }

        container gw "Containers" "C4 Рівень 2 — Container" {
            include *
            autoLayout lr
        }

        component api "ApiComponents" "C4 Рівень 3 — компоненти API & Realtime Server (довідково)" {
            include *
            autoLayout lr
        }

        deployment gw "Development" "DeploymentDevelopment" "4+1 Physical View — Development (Docker Compose)" {
            include *
            autoLayout lr
        }

        deployment gw "Staging" "DeploymentStaging" "4+1 Physical View — Staging VM (libvirt/KVM)" {
            include *
            autoLayout lr
        }

        deployment gw "Production" "DeploymentProduction" "4+1 Physical View — Production (Kubernetes)" {
            include *
            autoLayout lr
        }

        dynamic gw "JoinAndPlay" "Сценарій (+1): гравець приєднується до кімнати та робить хід" {
            player -> spa "Вводить код кімнати"
            spa -> api "POST /room/{code}/players"
            api -> mongo "addPlayer"
            spa -> api "emit join-room, ttt:place-sign"
            api -> redis "Стан гри + publish"
            autoLayout lr
        }

        styles {
            element "Element" {
                color #ffffff
            }
            element "Person" {
                background #08427b
                shape Person
            }
            element "Ops" {
                background #5a2d82
            }
            element "Software System" {
                background #1168bd
            }
            element "External" {
                background #999999
            }
            element "Container" {
                background #438dd5
            }
            element "Component" {
                background #85bbf0
                color #000000
            }
            element "Browser" {
                shape WebBrowser
            }
            element "Database" {
                shape Cylinder
            }
            element "Planned" {
                border dashed
                opacity 70
            }
            element "Infrastructure Node" {
                background #ffffff
                color #000000
            }
        }
    }
}
