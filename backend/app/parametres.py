from typing import Literal

from pydantic import BaseModel, Field


class Parametres(BaseModel):
    serie: Literal["demande", "stock"] = "demande"
    fenetre_jours: int = Field(28, ge=7, le=120)
    decalage_jours: int = Field(365, ge=1, le=730)
    seuil_alerte: float = Field(0.25, gt=0, le=5)
    imputation_max_jours: int = Field(5, ge=0, le=30)


PARAMETRES_DEFAUT = Parametres().model_dump()
