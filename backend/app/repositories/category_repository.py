from sqlalchemy.orm import Session
from app.db.models.category import Category
from app.schemas.category_schema import CategoryCreate, CategoryUpdate
from fastapi import HTTPException, status
from typing import List, Optional

def create_category(db: Session, category: CategoryCreate) -> Category:
    """Create a new category."""
    db_category = Category(
        name=category.name,
        description=category.description,
        department_id=category.department_id,
        tat_minutes=category.tat_minutes,
        is_active=category.is_active
    )
    db.add(db_category)
    db.commit()
    db.refresh(db_category)
    return db_category

def get_category(db: Session, category_id: int) -> Category:
    """Get a category by ID."""
    category = db.query(Category).filter(Category.id == category_id).first()
    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found"
        )
    return category

def get_category_by_name(db: Session, name: str) -> Optional[Category]:
    """Get a category by name."""
    return db.query(Category).filter(Category.name == name).first()

def get_category_by_id(db: Session, category_id: int) -> Optional[Category]:
    """Get a category by ID."""
    return db.query(Category).filter(Category.id == category_id).first()

def get_categories(db: Session, department_id: Optional[int] = None) -> List[Category]:
    """Get all categories, optionally filtered by department."""
    query = db.query(Category).order_by(Category.name.asc())
    if department_id:
        query = query.filter(Category.department_id == department_id)
    return query.all()

def update_category(db: Session, category_id: int, category: CategoryUpdate) -> Category:
    """Update a category."""
    db_category = get_category_by_id(db, category_id)
    if not db_category:
        raise HTTPException(status_code=404, detail="Category not found")

    for key, value in category.model_dump(exclude_unset=True).items():
        setattr(db_category, key, value)

    db.commit()
    db.refresh(db_category)
    return db_category

def delete_category(db: Session, category_id: int) -> bool:
    """Delete a category."""
    db_category = get_category_by_id(db, category_id)
    if not db_category:
        raise HTTPException(status_code=404, detail="Category not found")
    db.delete(db_category)
    db.commit()
    return True
