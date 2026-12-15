terraform {
  required_version = ">= 1.6.0"

  required_providers {
    # Гілка 0.8.x (legacy) — стабільна схема ресурсів.
    # 0.9.x — повний rewrite зі схемою, що змінювалась між мінорними версіями (ADR-0008).
    libvirt = {
      source  = "dmacvicar/libvirt"
      version = "~> 0.8.3"
    }
    local = {
      source  = "hashicorp/local"
      version = "~> 2.5"
    }
  }

  # Стан зберігається локально на гіпервізорі (ADR-0008).
  # terraform.tfstate* виключено з Git через .gitignore.
  backend "local" {
    path = "terraform.tfstate"
  }
}

provider "libvirt" {
  uri = var.libvirt_uri
}
