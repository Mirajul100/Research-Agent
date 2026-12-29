from pydantic import BaseModel , Field
from typing import List

# Define a Pydantic model for the Analytics object
class Analytics(BaseModel):
    link : str = Field(..., description="The connection string for the analytics.")
    name : str = Field(..., description="The name of the analytics.")
    role : str = Field(..., description="The role of the analytics.")
    description : str = Field(..., description="A brief description of the analytics.")
    
    @property
    def persona(self) -> str:
        """
        Returns a formatted string representing the persona of the analytics.
        """
        return f"Name: {self.name}\nRole: {self.role}\nDescription: {self.description}\nDescription: {self.description}\nLink: {self.link}"
    
class View(BaseModel):
    analysts : List[Analytics] = Field(..., description="A list of analytics associated with the view.")
    
class SearchQuery(BaseModel):
    search_query : str = Field(..., description="The search query string for web searches.")